const express = require('express');
const firebaseService = require('../services/firebaseService');
const storeDb = require('../services/storeDb');
const { optionalAuth } = require('../middleware/auth');

const router = express.Router();

// GET /api/store/dashboard — Full snapshot (sensors, controls, history, telemetry, status)
router.get('/dashboard', async (req, res) => {
  try {
    if (req.query.refresh === '1') {
      await firebaseService.syncFromFirebase();
    }
    return res.json({
      success: true,
      data: firebaseService.getSnapshot(),
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/store/sensors — Live sensors + status
router.get('/sensors', (req, res) => {
  const snapshot = firebaseService.getSnapshot();
  return res.json({
    success: true,
    sensors: snapshot.sensors,
    status: snapshot.status,
  });
});

// GET /api/store/telemetry — Time-series samples for charts
router.get('/telemetry', (req, res) => {
  const limit = Number(req.query.limit || 40);
  return res.json({
    success: true,
    telemetry: storeDb.getTelemetry(limit),
  });
});

// GET /api/store/controls — Current remote controls
router.get('/controls', (req, res) => {
  const snapshot = firebaseService.getSnapshot();
  return res.json({
    success: true,
    controls: snapshot.controls,
  });
});

// PATCH /api/store/controls — Update controls & thresholds on Firebase RTDB
router.patch('/controls', optionalAuth, async (req, res) => {
  try {
    const actor = req.user ? req.user.username : 'api-client';
    const updated = await firebaseService.patchControls(req.body || {}, actor);
    return res.json({
      success: true,
      message: 'Đã đồng bộ lệnh điều khiển lên Firebase & ESP32',
      controls: updated,
    });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
});

// POST /api/store/actions/mute-alarm — Mute active alarm on ESP32
router.post('/actions/mute-alarm', optionalAuth, async (req, res) => {
  try {
    const actor = req.user ? req.user.username : 'api-client';
    const controls = await firebaseService.triggerMuteAlarm(actor);
    return res.json({
      success: true,
      message: 'Đã gửi lệnh tắt còi báo động',
      controls,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/store/actions/reset-counter — Reset customer count on ESP32
router.post('/actions/reset-counter', optionalAuth, async (req, res) => {
  try {
    const actor = req.user ? req.user.username : 'api-client';
    const controls = await firebaseService.triggerResetCounter(actor);
    return res.json({
      success: true,
      message: 'Đã gửi lệnh reset bộ đếm khách hàng',
      controls,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/store/history — Alert history from Firebase + Backend audit logs
router.get('/history', (req, res) => {
  const snapshot = firebaseService.getSnapshot();
  return res.json({
    success: true,
    alerts: snapshot.history,
    auditLogs: snapshot.auditLogs,
  });
});

// GET /api/store/stream — Real-time Server-Sent Events (SSE)
router.get('/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendSnapshot = (payload) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  sendSnapshot(firebaseService.getSnapshot());
  firebaseService.emitter.on('update', sendSnapshot);

  req.on('close', () => {
    firebaseService.emitter.off('update', sendSnapshot);
  });
});

module.exports = router;
