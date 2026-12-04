const TOKEN_KEY = 'smart_store_token';

const state = {
  token: localStorage.getItem(TOKEN_KEY) || '',
  user: null,
  snapshot: null,
  sse: null,
  sliderDirty: false,
  users: [],
  controlsBusy: false,
  previousAlarmLevel: null,
  historySignature: '',
};

// ── Helpers ────────────────────────────────────────────────
const $ = (id) => document.getElementById(id);

function showToast(message, type = 'info') {
  const container = $('toastContainer');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3500);
}

async function apiFetch(url, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `HTTP ${res.status}`);
  }
  return data;
}

function formatUptime(sec = 0) {
  const s = Math.max(0, Number(sec) || 0);
  const h = String(Math.floor(s / 3600)).padStart(2, '0');
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const r = String(s % 60).padStart(2, '0');
  return `${h}:${m}:${r}`;
}

function formatTime(iso) {
  if (!iso) return '--:--:--';
  const d = new Date(iso);
  return d.toLocaleTimeString('vi-VN', { hour12: false });
}

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function setStreamStatus(connected) {
  const indicator = $('streamIndicator');
  indicator.classList.toggle('is-offline', !connected);
  $('streamStatusText').textContent = connected ? 'ĐANG TRỰC TUYẾN' : 'ĐANG KẾT NỐI LẠI';
}

// ── Auth & Session ─────────────────────────────────────────
async function bootstrapSession() {
  if ($('apiBaseUrl')) {
    $('apiBaseUrl').textContent = window.location.origin;
  }
  if (!state.token) {
    showAuthScreen();
    return;
  }
  try {
    const res = await apiFetch('/api/auth/me');
    state.user = res.user;
    enterDashboard();
  } catch {
    localStorage.removeItem(TOKEN_KEY);
    state.token = '';
    showAuthScreen();
  }
}

function showAuthScreen() {
  $('authScreen').classList.remove('hidden');
  $('appShell').classList.add('hidden');
  if (state.sse) {
    state.sse.close();
    state.sse = null;
  }
}

function enterDashboard() {
  $('authScreen').classList.add('hidden');
  $('appShell').classList.remove('hidden');

  if (state.user) {
    $('userName').textContent = state.user.fullName || state.user.username;
    $('userRole').textContent = state.user.role;
    $('userAvatar').textContent = (state.user.username || 'A')[0].toUpperCase();
  }
  document.querySelector('[data-view="users"]').classList.toggle(
    'hidden',
    state.user?.role !== 'admin'
  );

  fetchInitialDashboard();
  connectSSE();
  loadUsers();
}

async function fetchInitialDashboard() {
  try {
    const res = await apiFetch('/api/store/dashboard?refresh=1');
    if (res.data) renderSnapshot(res.data);
    return true;
  } catch (err) {
    showToast(`Lỗi tải dữ liệu: ${err.message}`, 'error');
    return false;
  }
}

function connectSSE() {
  if (state.sse) state.sse.close();
  const es = new EventSource('/api/store/stream');
  es.onopen = () => setStreamStatus(true);
  es.onmessage = (ev) => {
    try {
      const snapshot = JSON.parse(ev.data);
      renderSnapshot(snapshot);
    } catch {
      // ignore malformed event
    }
  };
  es.onerror = () => {
    setStreamStatus(false);
  };
  state.sse = es;
}

// ── Rendering Snapshot ─────────────────────────────────────
function renderSnapshot(snapshot) {
  state.snapshot = snapshot;
  const { sensors, controls, history, telemetry, auditLogs, status } = snapshot;
  const alarmLevel = Number(sensors.alarmLevel || 0);

  // Sidebar connection pills
  const espPill = $('espStatusPill');
  espPill.textContent = status.esp32Online ? 'ONLINE' : 'OFFLINE';
  espPill.className = `pill ${status.esp32Online ? 'pill-online' : 'pill-offline'}`;

  const fbPill = $('fbStatusPill');
  fbPill.textContent = status.firebaseConnected ? 'Đã kết nối' : 'Mất kết nối';
  fbPill.className = `pill ${status.firebaseConnected ? 'pill-online' : 'pill-offline'}`;

  $('espUptime').textContent = formatUptime(sensors.uptimeSec);
  $('lastSyncText').textContent = formatTime(status.lastFirebaseSyncAt);

  // Alarm Banner
  const banner = $('alarmBanner');
  const muteBannerBtn = $('muteAlarmBannerBtn');
  const lv = alarmLevel;
  banner.className = 'alarm-banner';

  if (lv === 3) {
    banner.classList.add('alarm-danger');
    $('alarmIcon').textContent = '🔥';
    $('alarmTitle').textContent = sensors.alarmMuted
      ? 'KHẨN CẤP CẤP 3: CHÁY / KHÍ GAS (ĐÃ TẮT CÒI)'
      : 'KHẨN CẤP CẤP 3: PHÁT HIỆN CHÁY / RÒ RỈ KHÍ GAS!';
    $('alarmDesc').textContent = `Nồng độ Gas (${sensors.gasLevel}) vượt ngưỡng (${controls.gasThreshold}). Cửa tự động mở & quạt hút đang chạy!`;
    muteBannerBtn.classList.toggle('hidden', Boolean(sensors.alarmMuted));
  } else if (lv === 2) {
    banner.classList.add('alarm-orange');
    $('alarmIcon').textContent = '🚨';
    $('alarmTitle').textContent = sensors.alarmMuted
      ? 'CẢNH BÁO CẤP 2: PHÁT HIỆN ĐỘT NHẬP (ĐÃ TẮT CÒI)'
      : 'CẢNH BÁO CẤP 2: PHÁT HIỆN ĐỘT NHẬP BAN ĐÊM!';
    $('alarmDesc').textContent = 'Cảm biến PIR phát hiện chuyển động khi đang bật Chế độ Bảo vệ.';
    muteBannerBtn.classList.toggle('hidden', Boolean(sensors.alarmMuted));
  } else if (lv === 1) {
    banner.classList.add('alarm-warning');
    $('alarmIcon').textContent = '🌡️';
    $('alarmTitle').textContent = 'Cảnh báo Cấp 1: Nhiệt độ kho cao';
    $('alarmDesc').textContent = `Nhiệt độ (${sensors.temperature}°C) vượt ngưỡng ${controls.tempThreshold}°C. Quạt làm mát đang hoạt động.`;
    muteBannerBtn.classList.add('hidden');
  } else {
    banner.classList.add('alarm-normal');
    $('alarmIcon').textContent = '🛡️';
    $('alarmTitle').textContent = 'Trạng thái: Bình thường (Cấp 0)';
    $('alarmDesc').textContent = 'Các cảm biến nhiệt độ, khí gas và an ninh đang trong ngưỡng an toàn.';
    muteBannerBtn.classList.add('hidden');
  }

  // KPI Cards
  const temperature = Number(sensors.temperature);
  const temperatureValid = Number.isFinite(temperature) && temperature > -40;
  $('valTemp').textContent = temperatureValid ? `${temperature.toFixed(1)} °C` : '-- °C';
  $('lblTempThresh').textContent = `${controls.tempThreshold}°C`;
  const tempOver = temperatureValid && temperature > Number(controls.tempThreshold);
  $('badgeTemp').textContent = !temperatureValid ? 'Chưa có dữ liệu' : tempOver ? 'Quá nhiệt' : 'Ổn định';
  $('badgeTemp').className = `mini-badge ${!temperatureValid ? '' : tempOver ? 'warn' : 'ok'}`;

  const humidity = Number(sensors.humidity);
  $('valHum').textContent = Number.isFinite(humidity) && humidity > 0
    ? `${humidity.toFixed(0)} %`
    : '-- %';

  const gasVal = Number(sensors.gasLevel || 0);
  const gasThresh = Number(controls.gasThreshold || 2500);
  $('valGas').textContent = gasVal;
  $('lblGasThresh').textContent = gasThresh;
  const gasPct = Math.min(100, Math.round((gasVal / 4095) * 100));
  const gasFill = $('gasProgress');
  gasFill.style.width = `${gasPct}%`;
  gasFill.style.background = gasVal > gasThresh ? '#ef4444' : gasVal > gasThresh * 0.8 ? '#f59e0b' : '#10b981';
  $('badgeGas').textContent = gasVal > gasThresh ? 'Nguy hiểm' : 'An toàn';
  $('badgeGas').className = `mini-badge ${gasVal > gasThresh ? 'bad' : 'ok'}`;

  $('valLightPct').textContent = `${sensors.lightPercent ?? 0} %`;
  $('valLightRaw').textContent = sensors.lightLevel ?? 0;
  $('lblDayNight').textContent = Number(sensors.lightLevel || 0) > 2000 ? 'Trời tối (Tự bật đèn)' : 'Ban ngày';

  $('valCustomer').textContent = sensors.customerCount ?? 0;

  // Device status pills (actual state reported by ESP32)
  const lightPill = $('stateLightPill');
  lightPill.textContent = `💡 Đèn: ${sensors.lightState ? 'BẬT' : 'TẮT'}`;
  lightPill.className = `dev-pill ${sensors.lightState ? 'on' : ''}`;

  const fanPill = $('stateFanPill');
  fanPill.textContent = `🌀 Quạt: ${sensors.fanState ? 'BẬT' : 'TẮT'}`;
  fanPill.className = `dev-pill ${sensors.fanState ? 'on' : ''}`;

  const doorPill = $('stateDoorPill');
  doorPill.textContent = `🚪 Cửa: ${sensors.doorOpen ? 'MỞ 90°' : 'ĐÓNG'}`;
  doorPill.className = `dev-pill ${sensors.doorOpen ? 'on' : ''}`;

  $('lblModeBadge').textContent = sensors.autoMode ? 'AUTO' : 'APP (Thủ công)';

  // Control Panel sync
  $('ctrlAutoMode').checked = Boolean(controls.autoMode);
  $('ctrlSecurityMode').checked = Boolean(controls.securityMode);
  $('ctrlWelcomeChime').checked = Boolean(controls.welcomeChime);

  const modeTag = $('controlModeTag');
  modeTag.textContent = controls.autoMode ? 'Chế độ AUTO' : 'Thủ công (APP)';
  modeTag.className = `tag ${controls.autoMode ? 'tag-auto' : 'tag-manual'}`;

  $('btnToggleLight').classList.toggle('active', Boolean(controls.lightOn));
  $('txtCtrlLight').textContent = controls.lightOn ? 'ĐANG BẬT' : 'TẮT';

  $('btnToggleFan').classList.toggle('active', Boolean(controls.fanOn));
  $('txtCtrlFan').textContent = controls.fanOn ? 'ĐANG BẬT' : 'TẮT';

  $('btnToggleDoor').classList.toggle('active', Boolean(controls.doorOpen));
  $('txtCtrlDoor').textContent = controls.doorOpen ? 'ĐANG MỞ' : 'ĐÓNG';
  document.querySelectorAll('.control-section input, .device-btn, .threshold-actions button')
    .forEach((control) => {
      control.disabled = state.controlsBusy;
    });

  if (!state.sliderDirty) {
    $('inputTempThreshold').value = controls.tempThreshold;
    $('previewTempThresh').textContent = `${controls.tempThreshold} °C`;
    $('inputGasThreshold').value = controls.gasThreshold;
    $('previewGasThresh').textContent = controls.gasThreshold;
  }

  // Alert badge
  const alertBadge = $('alertCountBadge');
  if (history && history.length > 0) {
    alertBadge.textContent = history.length;
    alertBadge.classList.remove('hidden');
  } else {
    alertBadge.classList.add('hidden');
  }

  renderCharts(telemetry || []);
  const historySignature = JSON.stringify([history || [], auditLogs || []]);
  if (historySignature !== state.historySignature) {
    state.historySignature = historySignature;
    renderHistory(history || [], auditLogs || []);
  }

  if (state.previousAlarmLevel !== null && alarmLevel > 0 && alarmLevel !== state.previousAlarmLevel) {
    showToast(
      alarmLevel === 3
        ? 'Cảnh báo khẩn cấp: phát hiện cháy hoặc khí gas.'
        : alarmLevel === 2
          ? 'Cảnh báo: phát hiện chuyển động khi bật chế độ bảo vệ.'
          : 'Cảnh báo: nhiệt độ cửa hàng đang vượt ngưỡng.',
      'error'
    );
  }
  state.previousAlarmLevel = alarmLevel;
}

// ── Canvas Charts ──────────────────────────────────────────
function drawDualLineChart(canvasId, seriesA, seriesB, maxVal) {
  const canvas = $(canvasId);
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const bounds = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  const w = Math.max(1, bounds.width);
  const h = Math.max(1, bounds.height);
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const padL = 40;
  const padR = 16;
  const padT = 16;
  const padB = 26;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  // Grid lines
  ctx.strokeStyle = '#e2e8f0';
  ctx.fillStyle = '#64748b';
  ctx.font = '11px Segoe UI, sans-serif';
  ctx.lineWidth = 1;

  for (let i = 0; i <= 4; i++) {
    const y = padT + (plotH * i) / 4;
    const val = Math.round(maxVal - (maxVal * i) / 4);
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(w - padR, y);
    ctx.stroke();
    ctx.fillText(String(val), 6, y + 4);
  }

  if (!seriesA.values.length) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '13px Segoe UI, sans-serif';
    ctx.fillText('Đang thu thập dữ liệu từ Firebase...', w / 2 - 110, h / 2);
    return;
  }

  const drawSeries = (values, color) => {
    const count = values.length;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    values.forEach((v, idx) => {
      const x = padL + (count === 1 ? plotW / 2 : (idx / (count - 1)) * plotW);
      const clamped = Math.max(0, Math.min(maxVal, Number(v) || 0));
      const y = padT + plotH - (clamped / maxVal) * plotH;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Latest point dot
    const lastV = Math.max(0, Math.min(maxVal, Number(values[count - 1]) || 0));
    const lastX = padL + (count === 1 ? plotW / 2 : plotW);
    const lastY = padT + plotH - (lastV / maxVal) * plotH;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(lastX, lastY, 4, 0, Math.PI * 2);
    ctx.fill();
  };

  drawSeries(seriesA.values, seriesA.color);
  drawSeries(seriesB.values, seriesB.color);

  // Time labels (first & last)
  const labels = seriesA.labels;
  ctx.fillStyle = '#64748b';
  ctx.font = '11px Segoe UI, sans-serif';
  if (labels.length > 0) {
    ctx.fillText(labels[0], padL, h - 6);
    if (labels.length > 1) {
      ctx.fillText(labels[labels.length - 1], w - padR - 50, h - 6);
    }
  }
}

function renderCharts(telemetry) {
  const labels = telemetry.map((p) => formatTime(p.t));
  drawDualLineChart(
    'envChart',
    { values: telemetry.map((p) => p.temperature), color: '#ef4444', labels },
    { values: telemetry.map((p) => p.humidity), color: '#06b6d4', labels },
    100
  );
  drawDualLineChart(
    'secChart',
    { values: telemetry.map((p) => Math.round((p.gasLevel || 0) / 40)), color: '#f59e0b', labels },
    { values: telemetry.map((p) => p.lightPercent), color: '#2563eb', labels },
    100
  );
}

// ── History & Audit Logs ───────────────────────────────────
function renderHistory(alerts, auditLogs) {
  const fbList = $('firebaseHistoryList');
  const search = $('historySearch').value.trim().toLocaleLowerCase('vi');
  const selectedEvent = $('historyFilter').value;
  const visibleAlerts = alerts.filter((item) => {
    const text = `${item.event} ${item.detail}`.toLocaleLowerCase('vi');
    return (selectedEvent === 'all' || item.event === selectedEvent) && (!search || text.includes(search));
  });
  const visibleAuditLogs = auditLogs.filter((log) => {
    const text = `${log.action} ${log.actor} ${log.detail}`.toLocaleLowerCase('vi');
    return !search || text.includes(search);
  });

  if (!visibleAlerts.length) {
    fbList.innerHTML = '<div class="empty-state">Không có cảnh báo phù hợp với bộ lọc.</div>';
  } else {
    fbList.innerHTML = visibleAlerts
      .map((item) => {
        const isFire = item.event === 'FIRE_ALERT';
        const isIntruder = item.event === 'INTRUDER_ALERT';
        return `
          <div class="timeline-item ${isFire ? 'alert-fire' : 'alert-intruder'}">
            <div>
              <div class="tl-title">${isFire ? '🔥 Cảnh báo Cháy / Gas' : isIntruder ? '🚨 Phát hiện Đột nhập' : escapeHtml(item.event)}</div>
              <div class="tl-detail">${escapeHtml(item.detail)}</div>
            </div>
            <span class="tl-time">Uptime: ${formatUptime(item.uptimeSec)}</span>
          </div>
        `;
      })
      .join('');
  }

  const auditList = $('auditLogList');
  if (!visibleAuditLogs.length) {
    auditList.innerHTML = '<div class="empty-state">Không có nhật ký phù hợp với bộ lọc.</div>';
  } else {
    auditList.innerHTML = visibleAuditLogs
      .map(
        (log) => `
          <div class="timeline-item">
            <div>
              <div class="tl-title">${escapeHtml(log.action)} &bull; <small>${escapeHtml(log.actor)}</small></div>
              <div class="tl-detail">${escapeHtml(log.detail)}</div>
            </div>
            <span class="tl-time">${formatTime(log.createdAt)}</span>
          </div>
        `
      )
      .join('');
  }
}

// ── User Management ────────────────────────────────────────
async function loadUsers() {
  const tbody = $('usersTableBody');
  if (!state.user || state.user.role !== 'admin') {
    tbody.innerHTML =
      '<tr><td colspan="6" class="empty-state">Chỉ tài khoản Admin mới có quyền xem & quản lý danh sách người dùng.</td></tr>';
    return;
  }
  try {
    const res = await apiFetch('/api/auth/users');
    state.users = res.users || [];
    renderUsers();
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-state">${escapeHtml(err.message)}</td></tr>`;
  }
}

function renderUsers() {
  const tbody = $('usersTableBody');
  const search = $('userSearch').value.trim().toLocaleLowerCase('vi');
  const users = state.users.filter((user) =>
    `${user.username} ${user.fullName} ${user.phone || ''} ${user.role}`
      .toLocaleLowerCase('vi')
      .includes(search)
  );
  $('userCount').textContent = `${users.length}/${state.users.length} tài khoản`;
  if (!users.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-state">Không tìm thấy tài khoản phù hợp.</td></tr>';
    return;
  }

  tbody.innerHTML = users
    .map(
      (u) => `
        <tr>
          <td><strong>${escapeHtml(u.username)}</strong></td>
          <td>${escapeHtml(u.fullName)}</td>
          <td>${escapeHtml(u.phone || '—')}</td>
          <td>
            <select class="role-select" data-user-id="${escapeHtml(u.id)}" ${u.id === state.user?.id || u.username === 'admin' ? 'disabled' : ''}>
              <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>admin</option>
              <option value="staff" ${u.role === 'staff' ? 'selected' : ''}>staff</option>
              <option value="driver" ${u.role === 'driver' ? 'selected' : ''}>driver</option>
            </select>
          </td>
          <td>${new Date(u.createdAt).toLocaleDateString('vi-VN')}</td>
          <td>
            ${
              u.username === 'admin' || u.id === state.user?.id
                ? '<span class="mini-badge ok">Đang dùng</span>'
                : `<button class="link-btn delete-user-btn" data-user-id="${escapeHtml(u.id)}" style="color:#ef4444">Xóa</button>`
            }
          </td>
        </tr>
      `
    )
    .join('');
}

// ── Control Actions ────────────────────────────────────────
async function updateControls(payload, successMsg) {
  if (state.controlsBusy) return false;
  state.controlsBusy = true;
  document.querySelectorAll('.control-section input, .device-btn, .threshold-actions button')
    .forEach((control) => {
      control.disabled = true;
    });
  try {
    await apiFetch('/api/store/controls', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    if (successMsg) showToast(successMsg, 'success');
    return true;
  } catch (err) {
    showToast(`Không thể gửi lệnh: ${err.message}`, 'error');
    await fetchInitialDashboard();
    return false;
  } finally {
    state.controlsBusy = false;
    document.querySelectorAll('.control-section input, .device-btn, .threshold-actions button')
      .forEach((control) => {
        control.disabled = false;
      });
  }
}

// ── Event Listeners ────────────────────────────────────────
document.querySelectorAll('.auth-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.auth-tab').forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    const isLogin = tab.dataset.authTab === 'login';
    $('loginForm').classList.toggle('hidden', !isLogin);
    $('registerForm').classList.toggle('hidden', isLogin);
  });
});

$('quickAdminBtn').addEventListener('click', () => {
  $('loginUsername').value = 'admin';
  $('loginPassword').value = 'admin123';
});

$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('loginError').classList.add('hidden');
  try {
    const res = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        username: $('loginUsername').value.trim(),
        password: $('loginPassword').value,
      }),
    });
    state.token = res.token;
    state.user = res.user;
    localStorage.setItem(TOKEN_KEY, res.token);
    showToast(`Chào mừng ${res.user.fullName}!`, 'success');
    enterDashboard();
  } catch (err) {
    $('loginError').textContent = err.message;
    $('loginError').classList.remove('hidden');
  }
});

$('registerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('regError').classList.add('hidden');
  try {
    await apiFetch('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        username: $('regUsername').value.trim(),
        fullName: $('regFullName').value.trim(),
        phone: $('regPhone').value.trim(),
        password: $('regPassword').value,
      }),
    });
    showToast('Đăng ký thành công! Vui lòng đăng nhập.', 'success');
    document.querySelector('[data-auth-tab="login"]').click();
    $('loginUsername').value = $('regUsername').value.trim();
  } catch (err) {
    $('regError').textContent = err.message;
    $('regError').classList.remove('hidden');
  }
});

$('logoutBtn').addEventListener('click', () => {
  localStorage.removeItem(TOKEN_KEY);
  state.token = '';
  state.user = null;
  showAuthScreen();
});

// Sidebar navigation
const viewTitles = {
  overview: 'Tổng quan & Điều khiển Cửa hàng',
  history: 'Lịch sử Cảnh báo & Nhật ký Hệ thống',
  users: 'Quản lý Tài khoản Truy cập',
  api: 'Tài liệu REST API & Kiểm thử',
};

document.querySelectorAll('.nav-item').forEach((item) => {
  item.addEventListener('click', () => {
    document.querySelectorAll('.nav-item').forEach((n) => n.classList.remove('active'));
    item.classList.add('active');
    const target = item.dataset.view;
    document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
    $(`view-${target}`).classList.add('active');
    $('viewTitle').textContent = viewTitles[target] || 'Smart Store PRO';
    $('sidebar').classList.remove('open');
    $('sidebarBackdrop').classList.remove('visible');
    $('mobileMenuBtn').setAttribute('aria-expanded', 'false');
    if (target === 'users') loadUsers();
    if (target === 'overview' && state.snapshot) renderCharts(state.snapshot.telemetry || []);
  });
});

$('mobileMenuBtn').addEventListener('click', () => {
  const isOpen = $('sidebar').classList.toggle('open');
  $('sidebarBackdrop').classList.toggle('visible', isOpen);
  $('mobileMenuBtn').setAttribute('aria-expanded', String(isOpen));
});
$('sidebarBackdrop').addEventListener('click', () => {
  $('sidebar').classList.remove('open');
  $('sidebarBackdrop').classList.remove('visible');
  $('mobileMenuBtn').setAttribute('aria-expanded', 'false');
});

$('forceSyncBtn').addEventListener('click', async () => {
  const button = $('forceSyncBtn');
  button.disabled = true;
  button.classList.add('is-loading');
  const synced = await fetchInitialDashboard();
  button.disabled = false;
  button.classList.remove('is-loading');
  if (synced) showToast('Đã đồng bộ dữ liệu mới nhất từ Firebase!', 'success');
});

// Switch controls
$('ctrlAutoMode').addEventListener('change', (e) => {
  updateControls(
    { autoMode: e.target.checked },
    e.target.checked ? 'Đã bật chế độ AUTO' : 'Đã chuyển sang chế độ Thủ công (APP)'
  );
});

$('ctrlSecurityMode').addEventListener('change', (e) => {
  updateControls(
    { securityMode: e.target.checked },
    e.target.checked ? 'Đã kích hoạt Chế độ Bảo vệ ban đêm!' : 'Đã tắt Chế độ Bảo vệ'
  );
});

$('ctrlWelcomeChime').addEventListener('change', (e) => {
  updateControls(
    { welcomeChime: e.target.checked },
    e.target.checked ? 'Đã bật chuông chào khách' : 'Đã tắt chuông chào khách'
  );
});

// Manual buttons (auto-switches off autoMode if currently AUTO so user action works immediately)
$('btnToggleLight').addEventListener('click', () => {
  const c = state.snapshot?.controls || {};
  const next = !c.lightOn;
  const payload = c.autoMode ? { autoMode: false, lightOn: next } : { lightOn: next };
  updateControls(payload, `Đèn cửa hàng: ${next ? 'BẬT' : 'TẮT'}`);
});

$('btnToggleFan').addEventListener('click', () => {
  const c = state.snapshot?.controls || {};
  const next = !c.fanOn;
  const payload = c.autoMode ? { autoMode: false, fanOn: next } : { fanOn: next };
  updateControls(payload, `Quạt thông gió: ${next ? 'BẬT' : 'TẮT'}`);
});

$('btnToggleDoor').addEventListener('click', () => {
  const c = state.snapshot?.controls || {};
  const next = !c.doorOpen;
  const payload = c.autoMode ? { autoMode: false, doorOpen: next } : { doorOpen: next };
  updateControls(payload, `Cửa Servo: ${next ? 'MỞ 90°' : 'ĐÓNG'}`);
});

// Sliders
$('inputTempThreshold').addEventListener('input', (e) => {
  state.sliderDirty = true;
  $('previewTempThresh').textContent = `${e.target.value} °C`;
});

$('inputGasThreshold').addEventListener('input', (e) => {
  state.sliderDirty = true;
  $('previewGasThresh').textContent = e.target.value;
});

$('saveThresholdsBtn').addEventListener('click', async () => {
  const tempThreshold = Number($('inputTempThreshold').value);
  const gasThreshold = Number($('inputGasThreshold').value);
  const saved = await updateControls(
    { tempThreshold, gasThreshold },
    'Đã lưu ngưỡng cảnh báo lên ESP32!'
  );
  if (saved) state.sliderDirty = false;
});

// Mute alarm & reset counter
async function handleMuteAlarm() {
  try {
    await apiFetch('/api/store/actions/mute-alarm', { method: 'POST' });
    showToast('Đã gửi lệnh tắt còi báo động!', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}
$('muteAlarmBannerBtn').addEventListener('click', handleMuteAlarm);
$('ctrlMuteBtn').addEventListener('click', handleMuteAlarm);

$('quickResetCounterBtn').addEventListener('click', async () => {
  try {
    await apiFetch('/api/store/actions/reset-counter', { method: 'POST' });
    showToast('Đã gửi lệnh reset bộ đếm khách về 0!', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    if (e.target.isConnected) e.target.disabled = false;
  }
});

// User management events
$('openAddUserBtn').addEventListener('click', () => $('addUserBox').classList.toggle('hidden'));
$('cancelAddUserBtn').addEventListener('click', () => $('addUserBox').classList.add('hidden'));

$('adminCreateUserForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const submitButton = e.submitter || e.target.querySelector('[type="submit"]');
  submitButton.disabled = true;
  try {
    await apiFetch('/api/auth/users', {
      method: 'POST',
      body: JSON.stringify({
        username: $('newUsername').value.trim(),
        fullName: $('newFullName').value.trim(),
        phone: $('newPhone').value.trim(),
        password: $('newPassword').value,
        role: $('newRole').value,
      }),
    });
    showToast('Đã tạo tài khoản mới!', 'success');
    e.target.reset();
    $('addUserBox').classList.add('hidden');
    loadUsers();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    submitButton.disabled = false;
  }
});

$('userSearch').addEventListener('input', renderUsers);
$('historySearch').addEventListener('input', () => {
  if (state.snapshot) renderHistory(state.snapshot.history || [], state.snapshot.auditLogs || []);
});
$('historyFilter').addEventListener('change', () => {
  if (state.snapshot) renderHistory(state.snapshot.history || [], state.snapshot.auditLogs || []);
});

$('exportHistoryBtn').addEventListener('click', () => {
  const snapshot = state.snapshot;
  if (!snapshot) {
    showToast('Chưa có dữ liệu để xuất.', 'error');
    return;
  }
  const rows = [
    ['Nhóm', 'Sự kiện', 'Chi tiết', 'Người thao tác', 'Thời gian / Uptime'],
    ...(snapshot.history || []).map((item) => [
      'Cảnh báo IoT',
      item.event,
      item.detail,
      '',
      formatUptime(item.uptimeSec),
    ]),
    ...(snapshot.auditLogs || []).map((log) => [
      'Nhật ký hệ thống',
      log.action,
      log.detail,
      log.actor,
      log.createdAt ? new Date(log.createdAt).toLocaleString('vi-VN') : '',
    ]),
  ];
  const csv = rows
    .map((row) => row.map((value) => `"${String(value ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\r\n');
  const file = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = `smart-store-history-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
  showToast('Đã xuất lịch sử thành tệp CSV.', 'success');
});

$('usersTableBody').addEventListener('change', async (e) => {
  if (!e.target.classList.contains('role-select')) return;
  const id = e.target.dataset.userId;
  try {
    await apiFetch(`/api/auth/users/${id}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role: e.target.value }),
    });
    showToast('Đã cập nhật vai trò người dùng!', 'success');
  } catch (err) {
    showToast(err.message, 'error');
    loadUsers();
  } finally {
    if (e.target.isConnected) e.target.disabled = false;
  }
});

$('usersTableBody').addEventListener('click', async (e) => {
  if (!e.target.classList.contains('delete-user-btn')) return;
  const id = e.target.dataset.userId;
  const user = state.users.find((item) => item.id === id);
  if (!user || !window.confirm(`Xóa tài khoản "${user.username}"? Thao tác này không thể hoàn tác.`)) return;
  e.target.disabled = true;
  try {
    await apiFetch(`/api/auth/users/${id}`, { method: 'DELETE' });
    showToast('Đã xóa tài khoản!', 'success');
    loadUsers();
  } catch (err) {
    showToast(err.message, 'error');
  }
});

// API Live Inspector
document.querySelectorAll('[data-test-url]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const url = btn.dataset.testUrl;
    $('apiTesterOutput').textContent = `// Đang gọi GET ${url}...`;
    try {
      const data = await apiFetch(url);
      $('apiTesterOutput').textContent = JSON.stringify(data, null, 2);
    } catch (err) {
      $('apiTesterOutput').textContent = `// Lỗi: ${err.message}`;
    }
  });
});

// Start app
bootstrapSession();
