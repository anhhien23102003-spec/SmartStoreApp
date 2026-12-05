const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const storeDb = require('../services/storeDb');
const { getJwtSecret, requireAuth } = require('../middleware/auth');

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

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  return res.json({
    success: true,
    user: req.user,
  });
});

// Registration and account administration are outside this project profile.
module.exports = router;
