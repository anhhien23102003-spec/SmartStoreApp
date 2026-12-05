/* global StoreProfile */
const { normalizeControls, validateControls, activeAlarms, ALERT_LABELS, gasStatus } = StoreProfile;
const $ = (id) => document.getElementById(id);
const TOKEN_KEY = 'smart_store_token';
const state = { token: localStorage.getItem(TOKEN_KEY) || '', snapshot: null, stream: null, dirty: false, busy: false };
const thresholdKeys = ['tempThreshold', 'humidityMin', 'humidityMax', 'alertDelaySec'];
const switches = { ctrlAutoMode: 'autoMode', ctrlSecurityMode: 'securityMode', ctrlLightOn: 'lightOn', ctrlAlertsEnabled: 'alertsEnabled', ctrlGasEnabled: 'gasEnabled' };

async function apiFetch(url, options = {}) {
  const response = await fetch(url, { ...options, headers: {
    'Content-Type': 'application/json', Authorization: 'Bearer ' + state.token, ...options.headers,
  } });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || 'Không kết nối được máy chủ');
  return result;
}
function message(text, error = false) {
  $('commandStatus').textContent = text;
  $('commandStatus').style.color = error ? '#b91c1c' : '#047857';
}
function setPill(id, online) {
  $(id).textContent = online ? 'Đã kết nối' : 'Mất kết nối';
  $(id).className = 'pill ' + (online ? 'pill-online' : 'pill-offline');
}
function setMenu(open) {
  $('sidebar').classList.toggle('open', open);
  $('sidebarBackdrop').classList.toggle('visible', open);
  $('mobileMenuBtn').setAttribute('aria-expanded', String(open));
}
function showLogin() {
  state.stream?.close();
  state.stream = null;
  $('authScreen').classList.remove('hidden');
  $('appShell').classList.add('hidden');
}
function renderHistory() {
  const items = (state.snapshot?.history || []).filter((item) =>
    ALERT_LABELS[item.event] && ($('historyFilter').value === 'ALL' || $('historyFilter').value === item.event));
  $('historyList').replaceChildren();
  if (!items.length) { $('historyList').textContent = 'Chưa có cảnh báo phù hợp.'; return; }
  for (const item of items) {
    const row = document.createElement('div');
    row.className = 'timeline-item ' + (item.event === 'CARD_DENIED' ? 'alert-intruder' : '');
    const text = document.createElement('div');
    const title = document.createElement('div'); title.className = 'tl-title'; title.textContent = ALERT_LABELS[item.event];
    const detail = document.createElement('div'); detail.className = 'tl-detail'; detail.textContent = item.detail;
    const time = document.createElement('span'); time.className = 'tl-time'; time.textContent = 'Uptime: ' + item.uptimeSec + 's';
    text.append(title, detail); row.append(text, time); $('historyList').append(row);
  }
}
function drawChart(id, key, color, max, unit) {
  const canvas = $(id), width = canvas.clientWidth;
  if (!width) return;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = width * ratio; canvas.height = 220 * ratio;
  const ctx = canvas.getContext('2d'); ctx.scale(ratio, ratio);
  const samples = (state.snapshot?.telemetry || []).slice(-40);
  ctx.font = '12px Segoe UI'; ctx.fillStyle = '#64748b';
  if (!samples.some((item) => Number.isFinite(item[key]))) { ctx.fillText('Đang chờ dữ liệu cảm biến…', 22, 100); return; }
  const left = 42, top = 16, bottom = 190, right = width - 16;
  const ceiling = Math.max(max, ...samples.map((item) => Number.isFinite(item[key]) ? item[key] : 0));
  for (let i = 0; i <= 4; i++) {
    const y = top + (bottom - top) * i / 4;
    ctx.strokeStyle = '#e2e8f0'; ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(right, y); ctx.stroke();
    ctx.fillText(String(Math.round(ceiling * (1 - i / 4))) + unit, 0, y + 4);
  }
  ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.beginPath();
  let penDown = false;
  samples.forEach((item, index) => {
    if (!Number.isFinite(item[key])) { penDown = false; return; }
    const x = left + index / Math.max(1, samples.length - 1) * (right - left);
    const y = bottom - Math.max(0, item[key]) / ceiling * (bottom - top);
    if (penDown) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    penDown = true;
  });
  ctx.stroke();
  ctx.fillText('Các mẫu gần nhất', left, 214);
}
function renderSnapshot(snapshot) {
  state.snapshot = snapshot;
  const sensors = snapshot.sensors || {}, controls = normalizeControls(snapshot.controls), status = snapshot.status || {};
  const available = status.deviceOnline && status.firmwareCompatible;
  setPill('espStatusPill', available); setPill('fbStatusPill', status.transportConnected);
  $('lastSyncText').textContent = status.lastSyncAt ? new Date(status.lastSyncAt).toLocaleTimeString('vi-VN') : '--';
  $('valTemp').textContent = available && sensors.environmentValid ? sensors.temperature + ' °C' : '--';
  $('valHum').textContent = available && sensors.environmentValid ? sensors.humidity + ' %' : '--';
  $('gasStatus').textContent = gasStatus(sensors, controls, available);
  $('ctrlGasEnabled').disabled = state.busy || !available || !sensors.gasSupported;
  $('lblTempThresh').textContent = controls.tempThreshold + '°C';
  $('lblHumRange').textContent = controls.humidityMin + '–' + controls.humidityMax + '%';
  $('stateDoorPill').textContent = '🚪 Cửa: ' + (available ? (sensors.doorOpen ? 'MỞ' : 'ĐÓNG') : 'CHƯA XÁC NHẬN');
  $('stateLightPill').textContent = '💡 Đèn: ' + (available ? (sensors.lightState ? 'BẬT' : 'TẮT') : 'CHƯA XÁC NHẬN');
  $('rfidStatus').textContent = !available ? 'Chờ UNO kết nối USB.' : !sensors.rfidReady ? 'Chưa kết nối được RC522.' : sensors.learningCard ? 'Đang chờ quét thẻ để lưu (10 giây).' : sensors.cardEnrolled ? 'Đã có thẻ mở cửa.' : 'Giữ nút tại mô hình 3 giây rồi quét thẻ để đăng ký.';
  $('modeText').textContent = 'Cửa ' + (controls.autoMode ? 'quét thẻ' : 'thủ công') + ' • Khóa cửa ' + (controls.securityMode ? 'bật' : 'tắt');
  for (const [id, key] of Object.entries(switches)) $(id).checked = controls[key];
  $('openDoorBtn').disabled = controls.securityMode || state.busy;
  if (!state.dirty) for (const key of thresholdKeys) $(key).value = controls[key];
  const alarms = available ? activeAlarms(sensors) : [];
  $('alarmBanner').className = 'alarm-banner ' + (!available ? 'alarm-warning' : alarms.length ? 'alarm-orange' : 'alarm-normal');
  $('alarmTitle').textContent = !available ? 'Chờ dữ liệu UNO qua USB' :
    alarms.length ? alarms.map((key) => ALERT_LABELS[key]).join(' • ') : 'Không có cảnh báo đang kích hoạt';
  $('alarmDesc').textContent = !available ?
    (status.lastError || (status.firmwareCompatible === false ? 'Nạp firmware UNO để sử dụng các chức năng đã chọn.' : 'Kiểm tra dây USB và cổng COM.')) :
    alarms.length ? (sensors.alarmMuted ? 'Đã tắt còi. Cảnh báo vẫn còn hiệu lực.' : 'Kiểm tra sự cố. Có thể tắt còi sau khi đã nhận biết cảnh báo.') :
    !sensors.environmentValid ? 'Chưa đọc được DHT11. Kiểm tra dây và nguồn cảm biến.' :
    controls.alertsEnabled ? 'Đang giám sát nhiệt độ, độ ẩm và trạng thái thẻ RFID.' : 'Giám sát nhiệt độ và độ ẩm đang tắt.';
  $('muteAlarmBtn').classList.toggle('hidden', !alarms.length || sensors.alarmMuted);
  renderHistory();
  drawChart('temperatureChart', 'temperature', '#ef4444', 60, '°');
  drawChart('humidityChart', 'humidity', '#06b6d4', 100, '%');
}
async function refresh(force = false) {
  const result = await apiFetch('/api/store/dashboard' + (force ? '?refresh=1' : ''));
  renderSnapshot(result.data);
}
async function sendControls(updates) {
  if (state.busy) return false;
  state.busy = true;
  document.querySelectorAll('.control-section input, .control-section button, #thresholdForm button, #muteAlarmBtn').forEach((el) => { el.disabled = true; });
  let success = false;
  try {
    const payload = validateControls(updates, normalizeControls(state.snapshot?.controls));
    const result = await apiFetch('/api/store/controls', { method: 'PATCH', body: JSON.stringify(payload) });
    renderSnapshot({ ...state.snapshot, controls: result.controls });
    message('UNO đã xác nhận lệnh. Trạng thái được cập nhật từ thiết bị.');
    success = true;
  } catch (error) {
    message(error.message, true);
    if (state.snapshot) renderSnapshot(state.snapshot);
  } finally {
    state.busy = false;
    document.querySelectorAll('.control-section input, .control-section button, #thresholdForm button, #muteAlarmBtn').forEach((el) => { el.disabled = false; });
    $('openDoorBtn').disabled = Boolean(state.snapshot?.controls?.securityMode);
    $('ctrlGasEnabled').disabled = !state.snapshot?.status?.deviceOnline || !state.snapshot?.status?.firmwareCompatible || !state.snapshot?.sensors?.gasSupported;
  }
  return success;
}
async function enterDashboard(user) {
  $('userName').textContent = user.fullName || user.username;
  $('authScreen').classList.add('hidden'); $('appShell').classList.remove('hidden');
  state.stream?.close();
  state.stream = new EventSource('/api/store/stream');
  state.stream.onopen = () => { $('streamStatusText').textContent = '● Đang cập nhật'; };
  state.stream.onmessage = (event) => { try { renderSnapshot(JSON.parse(event.data)); } catch { message('Không đọc được dữ liệu thiết bị', true); } };
  state.stream.onerror = () => {
    $('streamStatusText').textContent = 'Mất kết nối máy chủ';
    if (state.snapshot) renderSnapshot({ ...state.snapshot, status: { ...state.snapshot.status, deviceOnline: false, transportConnected: false } });
  };
  try { await refresh(); } catch (error) { message(error.message, true); }
}
$('loginForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = event.submitter; button.disabled = true;
  try {
    const result = await apiFetch('/api/auth/login', { method: 'POST', body: JSON.stringify({ username: $('loginUsername').value, password: $('loginPassword').value }) });
    state.token = result.token; localStorage.setItem(TOKEN_KEY, state.token);
    $('loginError').classList.add('hidden'); await enterDashboard(result.user);
  } catch (error) { $('loginError').textContent = error.message; $('loginError').classList.remove('hidden'); }
  finally { button.disabled = false; }
});
$('quickAdminBtn').onclick = () => { $('loginUsername').value = 'admin'; $('loginPassword').value = 'admin123'; };
$('logoutBtn').onclick = () => { state.token = ''; localStorage.removeItem(TOKEN_KEY); state.snapshot = null; showLogin(); };
for (const [id, key] of Object.entries(switches)) $(id).onchange = () => sendControls({ [key]: $(id).checked });
$('openDoorBtn').onclick = () => sendControls({ doorOpen: true });
$('closeDoorBtn').onclick = () => sendControls({ doorOpen: false });
$('muteAlarmBtn').onclick = () => sendControls({ muteAlarm: true });
$('thresholdForm').oninput = () => { state.dirty = true; $('thresholdStatus').textContent = 'Có thay đổi chưa lưu'; };
$('thresholdForm').onsubmit = async (event) => {
  event.preventDefault();
  const values = Object.fromEntries(thresholdKeys.map((key) => [key, Number($(key).value)]));
  if (await sendControls(values)) {
    state.dirty = false; $('thresholdStatus').textContent = 'Đã lưu ngưỡng'; renderSnapshot(state.snapshot);
  }
};
$('forceSyncBtn').onclick = async () => {
  $('forceSyncBtn').disabled = true;
  try { await refresh(true); } catch (error) { message(error.message, true); }
  finally { $('forceSyncBtn').disabled = false; }
};
$('historyFilter').onchange = renderHistory;
$('mobileMenuBtn').onclick = () => setMenu(!$('sidebar').classList.contains('open'));
$('sidebarBackdrop').onclick = () => setMenu(false);
document.querySelectorAll('[data-view]').forEach((button) => { button.onclick = () => {
  document.querySelectorAll('[data-view]').forEach((item) => item.classList.toggle('active', item === button));
  document.querySelectorAll('.view').forEach((view) => view.classList.toggle('active', view.id === 'view-' + button.dataset.view));
  $('viewTitle').textContent = button.dataset.view === 'overview' ? 'Tổng quan & điều khiển' : 'Lịch sử cảnh báo';
  setMenu(false);
  if (state.snapshot) renderSnapshot(state.snapshot);
}; });
window.addEventListener('resize', () => { if (state.snapshot) renderSnapshot(state.snapshot); });
(async () => {
  if (!state.token) return showLogin();
  try { const result = await apiFetch('/api/auth/me'); await enterDashboard(result.user); }
  catch { state.token = ''; localStorage.removeItem(TOKEN_KEY); showLogin(); }
})();
