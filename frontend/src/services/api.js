import Constants from 'expo-constants';

const DEFAULT_SERVER_URL = 'http://192.168.1.5:5000';
const expoHostUri =
  Constants.expoConfig?.hostUri ||
  Constants.expoGoConfig?.hostUri ||
  null;
const expoHost = expoHostUri ? new URL(`http://${expoHostUri}`).hostname : null;
const browserHost =
  typeof window !== 'undefined' && window.location?.hostname
    ? window.location.hostname
    : null;
const SERVER_URL = browserHost
  ? `http://${browserHost}:5000`
  : expoHost
    ? `http://${expoHost}:5000`
    : DEFAULT_SERVER_URL;
const FIREBASE_URL = 'https://arduino-realtime-db-26944-default-rtdb.firebaseio.com';

const session = {
  serverUrl: SERVER_URL,
  token: '',
  user: null,
  mode: 'backend', // 'backend' | 'firebase-direct'
};

export function getSession() {
  return { ...session };
}

export function setServerUrl(url) {
  const clean = String(url || '').trim().replace(/\/+$/, '');
  if (clean) {
    session.serverUrl = clean;
  }
}

export function clearSession() {
  session.token = '';
  session.user = null;
  session.mode = 'backend';
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 3500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || `HTTP ${res.status}`);
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

function authHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  if (session.token) {
    headers.Authorization = `Bearer ${session.token}`;
  }
  return headers;
}

export async function login(identifier, password) {
  try {
    const res = await fetchWithTimeout(
      `${session.serverUrl}/api/auth/login`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: identifier, password }),
      },
      3500
    );
    session.token = res.token;
    session.user = res.user;
    session.mode = 'backend';
    return { ...res, mode: 'backend' };
  } catch (err) {
    // Nếu lỗi mạng (khác Wi-Fi / server tắt) nhưng dùng tài khoản mẫu -> cho phép chế độ Firebase trực tiếp
    const isNetworkError =
      err.name === 'AbortError' || /network|failed|fetch|timeout/i.test(err.message || '');
    const directUsers = {
      admin: {
        password: 'admin123',
        id: 'usr_admin_01',
        fullName: 'Quản trị viên (Firebase Mode)',
        phone: '0901000001',
        role: 'admin',
      },
      staff01: {
        password: '123456',
        id: 'usr_staff_01',
        fullName: 'Nhân viên ca sáng (Firebase Mode)',
        phone: '0902000002',
        role: 'staff',
      },
    };
    const loginName = identifier.trim().toLowerCase();
    const directUser = directUsers[loginName];
    if (isNetworkError && directUser && password === directUser.password) {
      session.token = 'firebase_direct_demo';
      session.user = {
        id: directUser.id,
        username: loginName,
        fullName: directUser.fullName,
        phone: directUser.phone,
        role: directUser.role,
      };
      session.mode = 'firebase-direct';
      return {
        success: true,
        user: session.user,
        token: session.token,
        mode: 'firebase-direct',
      };
    }
    throw err;
  }
}

export async function register({ username, password, fullName, phone, role = 'staff' }) {
  return fetchWithTimeout(`${session.serverUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password, fullName, phone, role }),
  });
}

export async function pingServer(customUrl) {
  const target = (customUrl || session.serverUrl).replace(/\/+$/, '');
  const start = Date.now();
  const data = await fetchWithTimeout(`${target}/api/health`, {}, 3000);
  return {
    ...data,
    latencyMs: Date.now() - start,
  };
}

const localTelemetry = [];

function normalizeFirebaseSnapshot(raw) {
  const sensors = {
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
    ...(raw?.sensors || {}),
  };
  const controls = {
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
    ...(raw?.controls || {}),
  };
  const history = raw?.history
    ? Object.entries(raw.history)
        .map(([id, v]) => ({
          id,
          event: v?.event || 'UNKNOWN',
          detail: v?.detail || '',
          uptimeSec: Number(v?.uptimeSec || 0),
        }))
        .reverse()
    : [];

  localTelemetry.push({
    t: new Date().toISOString(),
    temperature: Number(sensors.temperature || 0),
    humidity: Number(sensors.humidity || 0),
    gasLevel: Number(sensors.gasLevel || 0),
    lightPercent: Number(sensors.lightPercent || 0),
  });
  if (localTelemetry.length > 20) {
    localTelemetry.shift();
  }

  return {
    sensors,
    controls,
    history,
    telemetry: [...localTelemetry],
    auditLogs: [],
    status: {
      firebaseConnected: true,
      esp32Online: sensors.uptimeSec > 0,
      lastFirebaseSyncAt: new Date().toISOString(),
      source: 'firebase-direct',
    },
  };
}

export async function fetchDashboard(refresh = false) {
  if (session.mode === 'backend') {
    try {
      const qs = refresh ? '?refresh=1' : '';
      const res = await fetchWithTimeout(
        `${session.serverUrl}/api/store/dashboard${qs}`,
        { headers: authHeaders() },
        3000
      );
      return { ...res.data, source: 'backend' };
    } catch {
      // Fallback sang Firebase RTDB trực tiếp nếu mất kết nối tới Server LAN
    }
  }

  const raw = await fetchWithTimeout(`${FIREBASE_URL}/smart_store.json`, {}, 4000);
  return { ...normalizeFirebaseSnapshot(raw), source: 'firebase-direct' };
}

export async function updateControls(updates) {
  if (session.mode === 'backend') {
    try {
      const res = await fetchWithTimeout(
        `${session.serverUrl}/api/store/controls`,
        {
          method: 'PATCH',
          headers: authHeaders(),
          body: JSON.stringify(updates),
        },
        3500
      );
      return res.controls;
    } catch {
      // Fallback sang Firebase
    }
  }

  return fetchWithTimeout(
    `${FIREBASE_URL}/smart_store/controls.json`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    },
    4000
  );
}

export async function muteAlarm() {
  if (session.mode === 'backend') {
    try {
      return await fetchWithTimeout(
        `${session.serverUrl}/api/store/actions/mute-alarm`,
        { method: 'POST', headers: authHeaders() },
        3500
      );
    } catch {
      // fallback
    }
  }
  return updateControls({ muteAlarm: true });
}

export async function resetCounter() {
  if (session.mode === 'backend') {
    try {
      return await fetchWithTimeout(
        `${session.serverUrl}/api/store/actions/reset-counter`,
        { method: 'POST', headers: authHeaders() },
        3500
      );
    } catch {
      // fallback
    }
  }
  return updateControls({ resetCounter: true });
}

export async function fetchUsers() {
  const res = await fetchWithTimeout(
    `${session.serverUrl}/api/auth/users`,
    { headers: authHeaders() },
    3500
  );
  return res.users || [];
}

export async function createUser(payload) {
  return register(payload);
}

export async function updateUserRole(id, role) {
  return fetchWithTimeout(`${session.serverUrl}/api/auth/users/${id}/role`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify({ role }),
  });
}

export async function deleteUser(id) {
  return fetchWithTimeout(`${session.serverUrl}/api/auth/users/${id}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
}
