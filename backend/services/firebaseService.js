const EventEmitter = require('events');
const storeDb = require('./storeDb');

const { PROFILE_ID, DEFAULT_CONTROLS, DEFAULT_SENSORS, normalizeControls, normalizeSensors, normalizeHistory, validateControls } = require('../../frontend/src/config/storeProfile');

const emitter = new EventEmitter();

let cache = {
  sensors: { ...DEFAULT_SENSORS },
  controls: { ...DEFAULT_CONTROLS },
  history: [],
  transportConnected: false,
  lastSyncAt: null,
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

function computeStatus() {
  const now = Date.now();
  const deviceOnline =
    cache.lastEsp32HeartbeatAt !== null && now - cache.lastEsp32HeartbeatAt <= 15000;

  const alarmLabels = {
    0: { level: 0, code: 'NORMAL', label: 'Bình thường', color: 'success' },
    1: { level: 1, code: 'HEAT', label: 'Cảnh báo nhiệt độ / độ ẩm', color: 'warning' },
    2: { level: 2, code: 'CARD_DENIED', label: 'Thẻ bị từ chối', color: 'orange' },
  };

  const alarmInfo = alarmLabels[cache.sensors.alarmLevel] || alarmLabels[0];

  return {
    profileId: PROFILE_ID,
    firmwareCompatible: cache.sensors.profileId === PROFILE_ID,
    firebaseUrl: getFirebaseUrl(),
    transportConnected: cache.transportConnected,
    deviceOnline,
    lastSyncAt: cache.lastSyncAt,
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

    const nextSensors = normalizeSensors(rawSensors);
    const nextControls = normalizeControls(rawControls);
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
    cache.transportConnected = true;
    cache.lastSyncAt = new Date(now).toISOString();
    cache.lastError = null;

    // Persist a telemetry point every ~3 seconds if data is meaningful
    if (now - lastTelemetrySavedAt >= 3000) {
      lastTelemetrySavedAt = now;
      storeDb.appendTelemetry({
        t: new Date(now).toISOString(),
        temperature: nextSensors.temperature,
        humidity: nextSensors.humidity,
        alarmLevel: Number(nextSensors.alarmLevel || 0),
      });
    }

    emitter.emit('update', getSnapshot());
    return getSnapshot();
  } catch (err) {
    cache.transportConnected = false;
    cache.lastError = err.message;
    emitter.emit('update', getSnapshot());
    return getSnapshot();
  }
}

async function patchControls(updates, actor = 'admin') {
  const allowed = validateControls(updates, cache.controls);

  const patched = await firebaseRequest('/smart_store/controls.json', {
    method: 'PATCH',
    body: JSON.stringify(allowed),
  });

  cache.controls = normalizeControls({ ...cache.controls, ...patched });
  cache.transportConnected = true;
  cache.lastSyncAt = new Date().toISOString();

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
  cache.controls = normalizeControls({ ...cache.controls, ...res });
  storeDb.addAuditLog({
    action: 'MUTE_ALARM',
    actor,
    detail: 'Đã gửi lệnh tắt còi báo động khẩn cấp tới ESP32',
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
  startPolling,
  stopPolling,
};
