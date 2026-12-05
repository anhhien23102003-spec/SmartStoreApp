import Constants from 'expo-constants';
import { normalizeControls, validateControls } from '../config/storeProfile';

const expoHostUri = Constants.expoConfig?.hostUri || Constants.expoGoConfig?.hostUri;
const expoHost = expoHostUri ? new URL('http://' + expoHostUri).hostname : null;
const browserHost = typeof window !== 'undefined' ? window.location?.hostname : null;
const session = { serverUrl: 'http://' + (browserHost || expoHost || '192.168.1.5') + ':5000', token: '', user: null, mode: 'backend' };
let lastControls = normalizeControls();

export function getSession() { return { ...session }; }
export function setServerUrl(url) {
  const clean = String(url || '').trim().replace(/\/+$/, '');
  if (clean) session.serverUrl = clean;
}
export function clearSession() {
  session.token = ''; session.user = null; lastControls = normalizeControls();
}
async function request(path, options = {}, timeoutMs = 6500) {
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(session.serverUrl + path, {
      ...options, signal: controller.signal, headers: { 'Content-Type': 'application/json',
        ...(session.token ? { Authorization: 'Bearer ' + session.token } : {}), ...options.headers },
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Máy chủ từ chối yêu cầu');
    return data;
  } finally { clearTimeout(timer); }
}
export async function login(identifier, password) {
  const result = await request('/api/auth/login', { method: 'POST', body: JSON.stringify({ username: identifier, password }) });
  session.token = result.token; session.user = result.user;
  return { ...result, mode: 'backend' };
}
export async function pingServer(customUrl) {
  if (customUrl) setServerUrl(customUrl);
  const start = Date.now(), result = await request('/api/health');
  return { ...result, latencyMs: Date.now() - start };
}
export async function fetchDashboard(refresh = false) {
  const result = await request('/api/store/dashboard' + (refresh ? '?refresh=1' : ''));
  lastControls = normalizeControls(result.data.controls);
  return { ...result.data, controls: lastControls, source: 'backend' };
}
export async function updateControls(updates) {
  const allowed = validateControls(updates, lastControls);
  const result = await request('/api/store/controls', { method: 'PATCH', body: JSON.stringify(allowed) });
  lastControls = normalizeControls(result.controls);
  return lastControls;
}
export async function muteAlarm() { return updateControls({ muteAlarm: true }); }
