const EventEmitter = require('events');
const storeDb = require('./storeDb');

const DEFAULT_SENSORS = {
  temperature: 0,
  humidity: 0,
  gasLevel: 0,
  lightLevel: 0,
  lightPercent: 0,
  customerCount: 0,
  alarmLevel: 0,
  alarmMuted: false,
  fireAlert: false,
  intruderAlert: false,
  autoMode: true,
  securityMode: false,
  lightState: false,
  fanState: false,
  doorOpen: false,
  uptimeSec: 0,
};

const DEFAULT_CONTROLS = {
  autoMode: true,
  securityMode: false,
  lightOn: false,
  fanOn: false,
  doorOpen: false,
  welcomeChime: true,
  muteAlarm: false,
  resetCounter: false,
  tempThreshold: 30,
  gasThreshold: 2500,
};

const emitter = new EventEmitter();

let cache = {
  sensors: { ...DEFAULT_SENSORS },
  controls: { ...DEFAULT_CONTROLS },
  history: [],
  firebaseConnected: false,
  lastFirebaseSyncAt: null,
  lastEsp32HeartbeatAt: null,
  lastSeenUptimeSec: null,
  lastError: null,
};

let pollTimer = null;
let lastTelemetrySavedAt = 0;

function getFirebaseUrl() {
  return (
    process.env.FIREBASE_URL ||
    'https://arduino-realtime-db-26944-default-rtdb.firebaseio.com'
  ).replace(/\/+$/, '');
}

async function firebaseRequest(path, options = {}) {
  const url = `${getFirebaseUrl()}${path}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Firebase HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timeout);
  }
}

function normalizeHistory(rawHistory) {
  if (!rawHistory || typeof rawHistory !== 'object') return [];
  return Object.entries(rawHistory)
    .map(([id, item]) => ({
      id,
      event: item?.event || 'UNKNOWN',
      detail: item?.detail || '',
      uptimeSec: Number(item?.uptimeSec || 0),
    }))
    .reverse();
}

function computeStatus() {
  const now = Date.now();
  const esp32Online =
    cache.lastEsp32HeartbeatAt !== null && now - cache.lastEsp32HeartbeatAt <= 15000;

  const alarmLabels = {
    0: { level: 0, code: 'NORMAL', label: 'Bình thường', color: 'success' },
    1: { level: 1, code: 'HEAT', label: 'Nhiệt độ cao', color: 'warning' },
    2: { level: 2, code: 'INTRUDER', label: 'Cảnh báo đột nhập', color: 'orange' },
    3: { level: 3, code: 'FIRE', label: 'CHÁY / KHÍ GAS CAO', color: 'danger' },
  };

  const alarmInfo = alarmLabels[cache.sensors.alarmLevel] || alarmLabels[0];

  return {
    firebaseUrl: getFirebaseUrl(),
    firebaseConnected: cache.firebaseConnected,
    esp32Online,
    lastFirebaseSyncAt: cache.lastFirebaseSyncAt,
    lastEsp32HeartbeatAt: cache.lastEsp32HeartbeatAt,
    lastError: cache.lastError,
    alarmInfo,
  };
}

function getSnapshot() {
  return {
    sensors: cache.sensors,
    controls: cache.controls,
    history: cache.history.slice(0, 50),
    telemetry: storeDb.getTelemetry(40),
    auditLogs: storeDb.getAuditLogs(30),
    status: computeStatus(),
  };
}

async function syncFromFirebase() {
  try {
    const data = await firebaseRequest('/smart_store.json');
    const now = Date.now();

    const rawSensors = data?.sensors || {};
    const rawControls = data?.controls || {};
    const rawHistory = data?.history || {};

    const nextSensors = { ...DEFAULT_SENSORS, ...rawSensors };
    const nextControls = { ...DEFAULT_CONTROLS, ...rawControls };
    const nextHistory = normalizeHistory(rawHistory);

    // Mark the first valid snapshot as a heartbeat, then keep updating
    // whenever uptime advances. This avoids reporting ESP32 offline forever
    // after a backend restart.
    if (
      Number(nextSensors.uptimeSec || 0) > 0 &&
      (cache.lastSeenUptimeSec === null ||
        nextSensors.uptimeSec !== cache.lastSeenUptimeSec)
    ) {
      cache.lastEsp32HeartbeatAt = now;
    }
    cache.lastSeenUptimeSec = nextSensors.uptimeSec;

    cache.sensors = nextSensors;
    cache.controls = nextControls;
    cache.history = nextHistory;
    cache.firebaseConnected = true;
    cache.lastFirebaseSyncAt = new Date(now).toISOString();
    cache.lastError = null;

    // Persist a telemetry point every ~3 seconds if data is meaningful
    if (now - lastTelemetrySavedAt >= 3000) {
      lastTelemetrySavedAt = now;
      storeDb.appendTelemetry({
        t: new Date(now).toISOString(),
        temperature: Number(nextSensors.temperature || 0),
        humidity: Number(nextSensors.humidity || 0),
        gasLevel: Number(nextSensors.gasLevel || 0),
        lightPercent: Number(nextSensors.lightPercent || 0),
        customerCount: Number(nextSensors.customerCount || 0),
        alarmLevel: Number(nextSensors.alarmLevel || 0),
      });
    }

    emitter.emit('update', getSnapshot());
    return getSnapshot();
  } catch (err) {
    cache.firebaseConnected = false;
    cache.lastError = err.message;
    emitter.emit('update', getSnapshot());
    return getSnapshot();
  }
}

async function patchControls(updates, actor = 'admin') {
  const allowed = {};
  const booleanKeys = [
    'autoMode',
    'securityMode',
    'lightOn',
    'fanOn',
    'doorOpen',
    'welcomeChime',
    'muteAlarm',
    'resetCounter',
  ];

  for (const key of booleanKeys) {
    if (typeof updates[key] === 'boolean') {
      allowed[key] = updates[key];
    }
  }

  if (updates.tempThreshold !== undefined) {
    const val = Number(updates.tempThreshold);
    if (Number.isNaN(val) || val < 10 || val > 60) {
      throw new Error('Ngưỡng nhiệt độ phải từ 10°C đến 60°C');
    }
    allowed.tempThreshold = Math.round(val * 10) / 10;
  }

  if (updates.gasThreshold !== undefined) {
    const val = Number(updates.gasThreshold);
    if (Number.isNaN(val) || val < 500 || val > 4000) {
      throw new Error('Ngưỡng khí Gas phải từ 500 đến 4000');
    }
    allowed.gasThreshold = Math.round(val);
  }

  if (Object.keys(allowed).length === 0) {
    throw new Error('Không có tham số điều khiển hợp lệ để cập nhật');
  }

  const patched = await firebaseRequest('/smart_store/controls.json', {
    method: 'PATCH',
    body: JSON.stringify(allowed),
  });

  cache.controls = { ...cache.controls, ...patched };
  cache.firebaseConnected = true;
  cache.lastFirebaseSyncAt = new Date().toISOString();

  const summary = Object.entries(allowed)
    .map(([k, v]) => `${k}=${v}`)
    .join(', ');

  storeDb.addAuditLog({
    action: 'CONTROL_UPDATE',
    actor,
    detail: `Cập nhật điều khiển: ${summary}`,
  });

  emitter.emit('update', getSnapshot());
  return cache.controls;
}

async function triggerMuteAlarm(actor = 'admin') {
  const res = await firebaseRequest('/smart_store/controls.json', {
    method: 'PATCH',
    body: JSON.stringify({ muteAlarm: true }),
  });
  cache.controls = { ...cache.controls, ...res };
  storeDb.addAuditLog({
    action: 'MUTE_ALARM',
    actor,
    detail: 'Đã gửi lệnh tắt còi báo động khẩn cấp tới ESP32',
  });
  emitter.emit('update', getSnapshot());
  return cache.controls;
}

async function triggerResetCounter(actor = 'admin') {
  const res = await firebaseRequest('/smart_store/controls.json', {
    method: 'PATCH',
    body: JSON.stringify({ resetCounter: true }),
  });
  cache.controls = { ...cache.controls, ...res };
  storeDb.addAuditLog({
    action: 'RESET_COUNTER',
    actor,
    detail: 'Đã gửi lệnh reset bộ đếm khách hàng về 0',
  });
  emitter.emit('update', getSnapshot());
  return cache.controls;
}

function startPolling() {
  const intervalMs = Number(process.env.FIREBASE_POLL_MS || 2000);
  if (pollTimer) clearInterval(pollTimer);
  syncFromFirebase();
  pollTimer = setInterval(syncFromFirebase, intervalMs);
  console.log(`🔄 Firebase Sync Engine đang đồng bộ mỗi ${intervalMs}ms`);
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

module.exports = {
  emitter,
  getSnapshot,
  syncFromFirebase,
  patchControls,
  triggerMuteAlarm,
  triggerResetCounter,
  startPolling,
  stopPolling,
};
