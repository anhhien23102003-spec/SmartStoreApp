const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const storeDb = require('../services/storeDb');
const { getJwtSecret, requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// POST /api/auth/login (Hỗ trợ đăng nhập bằng username hoặc số điện thoại)
router.post('/login', (req, res) => {
  try {
    const { username, identifier, password } = req.body;
    const loginKey = String(username || identifier || '').trim();

    if (!loginKey || !password) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập tài khoản (ID / SĐT) và mật khẩu',
      });
    }

    const user = storeDb.findUserByIdentifier(loginKey);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Tài khoản hoặc mật khẩu không đúng',
      });
    }

    const isMatch = bcrypt.compareSync(password, user.password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Tài khoản hoặc mật khẩu không đúng',
      });
    }

    const token = jwt.sign(
      { id: user.id, username: user.username, role: user.role },
      getJwtSecret(),
      { expiresIn: '7d' }
    );

    storeDb.addAuditLog({
      action: 'USER_LOGIN',
      actor: user.username,
      detail: `${user.fullName} (${user.role}) đã đăng nhập hệ thống`,
    });

    return res.json({
      success: true,
      message: 'Đăng nhập thành công',
      token,
      user: storeDb.sanitizeUser(user),
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/auth/register
router.post('/register', (req, res) => {
  try {
    const { username, password, fullName, phone } = req.body;
    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập đầy đủ username và password',
      });
    }
    if (String(username).trim().length < 3) {
      return res.status(400).json({
        success: false,
        message: 'Tên đăng nhập phải có ít nhất 3 ký tự',
      });
    }
    if (String(password).length < 4) {
      return res.status(400).json({
        success: false,
        message: 'Mật khẩu phải có ít nhất 4 ký tự',
      });
    }

    const created = storeDb.createUser({
      username,
      password,
      fullName,
      phone,
      role: 'staff',
    });

    storeDb.addAuditLog({
      action: 'USER_CREATE',
      actor: 'system',
      detail: `Tạo tài khoản mới: ${created.username} (${created.role})`,
    });

    return res.status(201).json({
      success: true,
      message: 'Đăng ký tài khoản thành công',
      user: created,
    });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  return res.json({
    success: true,
    user: req.user,
  });
});

// POST /api/auth/users (Admin tạo tài khoản và chọn vai trò)
router.post('/users', requireAuth, requireAdmin, (req, res) => {
  try {
    const { username, password, fullName, phone, role } = req.body;
    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập tên đăng nhập và mật khẩu',
      });
    }
    if (String(username).trim().length < 3) {
      return res.status(400).json({
        success: false,
        message: 'Tên đăng nhập phải có ít nhất 3 ký tự',
      });
    }
    if (String(password).length < 4) {
      return res.status(400).json({
        success: false,
        message: 'Mật khẩu phải có ít nhất 4 ký tự',
      });
    }
    if (!['admin', 'staff', 'driver'].includes(role)) {
      return res.status(400).json({
        success: false,
        message: 'Vai trò không hợp lệ',
      });
    }

    const created = storeDb.createUser({ username, password, fullName, phone, role });
    storeDb.addAuditLog({
      action: 'USER_CREATE',
      actor: req.user.username,
      detail: `Tạo tài khoản mới: ${created.username} (${created.role})`,
    });

    return res.status(201).json({
      success: true,
      message: 'Tạo tài khoản thành công',
      user: created,
    });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
});

// GET /api/auth/users (Admin xem danh sách tài khoản)
router.get('/users', requireAuth, requireAdmin, (req, res) => {
  return res.json({
    success: true,
    users: storeDb.listUsers(),
  });
});

// PATCH /api/auth/users/:id/role (Admin đổi quyền)
router.patch('/users/:id/role', requireAuth, requireAdmin, (req, res) => {
  try {
    if (req.params.id === req.user.id) {
      return res.status(400).json({
        success: false,
        message: 'Không thể tự thay đổi vai trò của tài khoản đang đăng nhập',
      });
    }
    const updated = storeDb.updateUserRole(req.params.id, req.body.role);
    if (!updated) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy người dùng' });
    }
    storeDb.addAuditLog({
      action: 'USER_ROLE_UPDATE',
      actor: req.user.username,
      detail: `Đổi vai trò ${updated.username} thành ${updated.role}`,
    });
    return res.json({ success: true, user: updated });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
});

// DELETE /api/auth/users/:id (Admin xóa user)
router.delete('/users/:id', requireAuth, requireAdmin, (req, res) => {
  try {
    if (req.params.id === req.user.id) {
      return res.status(400).json({
        success: false,
        message: 'Không thể tự xóa tài khoản đang đăng nhập',
      });
    }
    const deleted = storeDb.deleteUser(req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy người dùng' });
    }
    storeDb.addAuditLog({
      action: 'USER_DELETE',
      actor: req.user.username,
      detail: `Đã xóa tài khoản ID ${req.params.id}`,
    });
    return res.json({ success: true, message: 'Đã xóa tài khoản' });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
});

module.exports = router;
