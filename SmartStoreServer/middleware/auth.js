const jwt = require('jsonwebtoken');
const storeDb = require('../services/storeDb');

function getJwtSecret() {
  return process.env.JWT_SECRET || 'smart_store_secret_token_key_2026';
}

function extractToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return null;
}

function requireAuth(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Thiếu token xác thực (Authorization: Bearer <token>)',
    });
  }
  try {
    const decoded = jwt.verify(token, getJwtSecret());
    const user = storeDb.findUserById(decoded.id);
    if (!user) {
      return res.status(401).json({ success: false, message: 'Tài khoản không còn tồn tại' });
    }
    req.user = storeDb.sanitizeUser(user);
    return next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      message: 'Token không hợp lệ hoặc đã hết hạn',
    });
  }
}

function optionalAuth(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    req.user = null;
    return next();
  }
  try {
    const decoded = jwt.verify(token, getJwtSecret());
    const user = storeDb.findUserById(decoded.id);
    req.user = user ? storeDb.sanitizeUser(user) : null;
  } catch {
    req.user = null;
  }
  return next();
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Chỉ quản trị viên (admin) mới có quyền thực hiện thao tác này',
    });
  }
  return next();
}

module.exports = {
  getJwtSecret,
  requireAuth,
  optionalAuth,
  requireAdmin,
};
