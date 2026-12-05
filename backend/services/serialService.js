const EventEmitter = require('node:events');
const { SerialPort } = require('serialport');
const storeDb = require('./storeDb');
const { PROFILE_ID, DEFAULT_CONTROLS, DEFAULT_SENSORS, normalizeControls, normalizeSensors,
  validateControls, ALERT_LABELS } = require('../../frontend/src/config/storeProfile');

function encodeCommand(id, updates) {
  const codes = { autoMode: 'A', securityMode: 'S', lightOn: 'L', doorOpen: 'O', alertsEnabled: 'E', muteAlarm: 'M', gasEnabled: 'G', tempThreshold: 'T', humidityMin: 'N', humidityMax: 'X', alertDelaySec: 'D' };
  const entries = Object.entries(updates);
  // M=0 has no side effect; omit it in a multi-field command to retain RX headroom.
  const values = entries.filter(([key, value]) => entries.length === 1 || key !== 'muteAlarm' || value !== false);
  const command = 'SET ' + id + ' ' + values.map(([key, value]) => codes[key] + '=' + (typeof value === 'boolean' ? Number(value) : value)).join(' ') + '\n';
  if (Buffer.byteLength(command) > 63) throw new Error('Lệnh điều khiển quá dài');
  return command;
}

function createSerialService({ createPort = (options) => new SerialPort(options), db = storeDb,
  portPath = process.env.SERIAL_PORT || '', commandTimeout = 4000 } = {}) {
  const emitter = new EventEmitter();
  let port = null, reconnectTimer = null, heartbeatTimer = null, stopped = true;
  let input = '', dropping = false, lastSeenAt = 0, lastSampleAt = 0, lastError = null, nextId = 1;
  let sensors = { ...DEFAULT_SENSORS }, controls = { ...DEFAULT_CONTROLS };
  const pending = new Map();

  function getSnapshot() {
    const transportConnected = Boolean(port?.isOpen);
    return { sensors, controls, history: db.getDeviceHistory(), telemetry: db.getTelemetry(40), auditLogs: [],
      status: { transport: 'serial', deviceName: 'Arduino UNO', serialPort: portPath || null,
        transportConnected, deviceOnline: transportConnected && lastSeenAt > 0 && Date.now() - lastSeenAt < 7000,
        firmwareCompatible: sensors.profileId === PROFILE_ID, lastSyncAt: lastSeenAt ? new Date(lastSeenAt).toISOString() : null,
        lastError } };
  }
  function emit() { emitter.emit('update', getSnapshot()); }
  function failPending(message) {
    for (const item of pending.values()) { clearTimeout(item.timer); item.reject(new Error(message)); }
    pending.clear();
  }
  function receiveLine(line) {
    let message;
    try { message = JSON.parse(line); } catch { return; }
    if (!message || typeof message !== 'object') return;
    if (message.type === 'snapshot' && message.sensors?.profileId === PROFILE_ID) {
      sensors = normalizeSensors(message.sensors);
      controls = normalizeControls(message.controls);
      lastSeenAt = Date.now(); lastError = null;
      if (lastSeenAt - lastSampleAt >= 2000) {
        lastSampleAt = lastSeenAt;
        db.appendTelemetry({ t: new Date(lastSeenAt).toISOString(), temperature: sensors.temperature,
          humidity: sensors.humidity, alarmLevel: sensors.alarmLevel });
      }
      emit();
    } else if (message.type === 'event' && Object.hasOwn(ALERT_LABELS, message.event)) {
      db.addDeviceEvent({ event: message.event, detail: String(message.detail || '').slice(0, 160), uptimeSec: Number(message.uptimeSec || 0) });
      emit();
    } else if (message.type === 'ack' && pending.has(message.id)) {
      const item = pending.get(message.id); pending.delete(message.id); clearTimeout(item.timer);
      if (message.ok !== true) { item.reject(new Error('UNO từ chối lệnh: ' + (message.error || 'tham số không hợp lệ'))); return; }
      // Apply controls only after the physical board has acknowledged them.
      controls = normalizeControls(message.controls);
      db.addAuditLog({ action: 'CONTROL_UPDATE', actor: item.actor, detail: JSON.stringify(item.updates) });
      item.resolve(controls); emit();
    }
  }
  function receive(chunk) {
    for (const character of chunk.toString('utf8')) {
      if (character === '\n') {
        if (!dropping && input.trim()) receiveLine(input.trim());
        input = ''; dropping = false;
      } else if (!dropping) {
        input += character;
        if (input.length > 4096) { input = ''; dropping = true; }
      }
    }
  }
  function scheduleReconnect() {
    if (!stopped && !reconnectTimer) reconnectTimer = setTimeout(() => { reconnectTimer = null; connect(); }, 3000);
  }
  function connect() {
    if (stopped || !portPath) return;
    input = ''; dropping = false; lastSeenAt = 0;
    try {
      port = createPort({ path: portPath, baudRate: 115200 });
      port.on('data', receive);
      port.on('open', () => { lastError = 'Đang chờ UNO khởi động và gửi dữ liệu'; emit(); });
      port.on('error', (error) => { lastError = error.message; failPending('Mất kết nối USB'); emit(); if (!port?.isOpen) scheduleReconnect(); });
      port.on('close', () => { lastSeenAt = 0; lastError = 'Đã ngắt USB'; failPending(lastError); emit(); scheduleReconnect(); });
    } catch (error) { lastError = error.message; emit(); scheduleReconnect(); }
  }
  function start() {
    if (!stopped) return;
    stopped = false;
    if (!portPath) lastError = 'Chưa chọn cổng COM. Chạy npm run ports rồi đặt SERIAL_PORT trong backend/.env.';
    connect(); heartbeatTimer = setInterval(emit, 2000); emit();
  }
  function stop() {
    stopped = true; clearTimeout(reconnectTimer); clearInterval(heartbeatTimer); reconnectTimer = null;
    failPending('Backend đã dừng');
    if (port?.isOpen) port.close();
  }
  async function patchControls(updates, actor = 'admin') {
    const allowed = validateControls(updates, controls);
    if (!getSnapshot().status.deviceOnline) throw new Error('UNO chưa kết nối. Kiểm tra cổng COM, dây USB và firmware.');
    if (Object.hasOwn(allowed, 'gasEnabled') && !sensors.gasSupported) {
      throw new Error('Cần nạp firmware UNO mới có hỗ trợ khí gas trước khi bật/tắt chức năng này.');
    }
    if (pending.size) throw new Error('Đang chờ UNO xác nhận lệnh trước, vui lòng thử lại.');
    const id = nextId; nextId = nextId >= 9999 ? 1 : nextId + 1;
    const command = encodeCommand(id, allowed);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { pending.delete(id); reject(new Error('UNO chưa xác nhận lệnh. Kiểm tra kết nối và thử lại.')); }, commandTimeout);
      pending.set(id, { resolve, reject, timer, actor, updates: allowed });
      port.write(command, (error) => {
        if (error && pending.has(id)) { clearTimeout(timer); pending.delete(id); reject(error); }
      });
    });
  }
  return { emitter, getSnapshot, patchControls, triggerMuteAlarm: (actor) => patchControls({ muteAlarm: true }, actor),
    start, stop, refresh: async () => getSnapshot() };
}

module.exports = { ...createSerialService(), createSerialService, encodeCommand };
