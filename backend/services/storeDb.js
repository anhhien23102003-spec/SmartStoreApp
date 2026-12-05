const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

const DATA_DIR = process.env.SMART_STORE_DATA_DIR || path.join(__dirname, '..', 'data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');

const MAX_TELEMETRY = 80;
const MAX_AUDIT_LOGS = 150;

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function createDefaultData() {
  const adminPassword = bcrypt.hashSync('admin123', 10);
  const staffPassword = bcrypt.hashSync('123456', 10);
  return {
    users: [
      {
        id: 'usr_admin_01',
        username: 'admin',
        password: adminPassword,
        fullName: 'Quản trị viên Smart Store',
        phone: '0901000001',
        role: 'admin',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'usr_staff_01',
        username: 'staff01',
        password: staffPassword,
        fullName: 'Nhân viên ca sáng',
        phone: '0902000002',
        role: 'staff',
        createdAt: new Date().toISOString(),
      },
    ],
    telemetry: [],
    deviceHistory: [],
    auditLogs: [
      {
        id: 'log_init_01',
        action: 'SYSTEM_INIT',
        actor: 'system',
        detail: 'Khởi tạo Smart Store Backend & Firebase Sync Engine',
        createdAt: new Date().toISOString(),
      },
    ],
  };
}

let state = null;

function loadStore() {
  ensureDataDir();
  if (!fs.existsSync(STORE_FILE)) {
    state = createDefaultData();
    saveStore();
    return state;
  }
  try {
    const raw = fs.readFileSync(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    state = {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      telemetry: Array.isArray(parsed.telemetry) ? parsed.telemetry : [],
      deviceHistory: Array.isArray(parsed.deviceHistory) ? parsed.deviceHistory : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
    };
    if (state.users.length === 0) {
      state.users = createDefaultData().users;
      saveStore();
    }
  } catch (err) {
    console.error('⚠️ Lỗi đọc store.json, tạo lại dữ liệu mặc định:', err.message);
    state = createDefaultData();
    saveStore();
  }
  return state;
}

function saveStore() {
  ensureDataDir();
  const tempFile = `${STORE_FILE}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tempFile, STORE_FILE);
}

function getStore() {
  if (!state) return loadStore();
  return state;
}

function sanitizeUser(user) {
  if (!user) return null;
  const { password, ...safe } = user;
  return safe;
}

function findUserByIdentifier(identifier) {
  const clean = String(identifier || '').trim().toLowerCase();
  return getStore().users.find(
    (u) => u.username.toLowerCase() === clean || (u.phone && u.phone.toLowerCase() === clean)
  );
}

function findUserById(id) {
  return getStore().users.find((u) => u.id === id);
}

function listUsers() {
  return getStore().users.map(sanitizeUser);
}

function createUser({ username, password, fullName, phone, role }) {
  const store = getStore();
  const cleanUsername = String(username || '').trim();
  const cleanPhone = String(phone || '').trim();

  if (store.users.some((u) => u.username.toLowerCase() === cleanUsername.toLowerCase())) {
    throw new Error('Tài khoản đã tồn tại');
  }
  if (cleanPhone && store.users.some((u) => u.phone === cleanPhone)) {
    throw new Error('Số điện thoại đã được sử dụng');
  }

  const newUser = {
    id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    username: cleanUsername,
    password: bcrypt.hashSync(password, 10),
    fullName: String(fullName || cleanUsername).trim(),
    phone: cleanPhone,
    role: ['admin', 'staff', 'driver'].includes(role) ? role : 'staff',
    createdAt: new Date().toISOString(),
  };
  store.users.push(newUser);
  saveStore();
  return sanitizeUser(newUser);
}

function updateUserRole(id, role) {
  const store = getStore();
  const user = store.users.find((u) => u.id === id);
  if (!user) return null;
  if (!['admin', 'staff', 'driver'].includes(role)) {
    throw new Error('Vai trò không hợp lệ');
  }
  user.role = role;
  saveStore();
  return sanitizeUser(user);
}

function deleteUser(id) {
  const store = getStore();
  const idx = store.users.findIndex((u) => u.id === id);
  if (idx === -1) return false;
  if (store.users[idx].username === 'admin') {
    throw new Error('Không thể xóa tài khoản admin gốc');
  }
  store.users.splice(idx, 1);
  saveStore();
  return true;
}

function appendTelemetry(sample) {
  const store = getStore();
  store.telemetry.push(sample);
  if (store.telemetry.length > MAX_TELEMETRY) {
    store.telemetry = store.telemetry.slice(-MAX_TELEMETRY);
  }
  saveStore();
}

function getTelemetry(limit = 40) {
  const items = getStore().telemetry;
  return items.slice(-Math.max(1, Math.min(limit, MAX_TELEMETRY)));
}

function addAuditLog({ action, actor, detail }) {
  const store = getStore();
  const entry = {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    action,
    actor: actor || 'system',
    detail,
    createdAt: new Date().toISOString(),
  };
  store.auditLogs.unshift(entry);
  if (store.auditLogs.length > MAX_AUDIT_LOGS) {
    store.auditLogs = store.auditLogs.slice(0, MAX_AUDIT_LOGS);
  }
  saveStore();
  return entry;
}

function getAuditLogs(limit = 50) {
  return getStore().auditLogs.slice(0, limit);
}

function addDeviceEvent(event) {
  const store = getStore();
  const entry = { ...event, id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`, createdAt: new Date().toISOString() };
  store.deviceHistory.unshift(entry);
  store.deviceHistory = store.deviceHistory.slice(0, 80);
  saveStore();
  return entry;
}
function getDeviceHistory() { return getStore().deviceHistory.slice(0, 50); }

module.exports = {
  addDeviceEvent,
  getDeviceHistory,
  loadStore,
  sanitizeUser,
  findUserByIdentifier,
  findUserById,
  listUsers,
  createUser,
  updateUserRole,
  deleteUser,
  appendTelemetry,
  getTelemetry,
  addAuditLog,
  getAuditLogs,
};
