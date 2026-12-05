const express = require('express');
const deviceService = require('../services/deviceService');
const storeDb = require('../services/storeDb');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// GET /api/store/dashboard — Full snapshot (sensors, controls, history, telemetry, status)
router.get('/dashboard', async (req, res) => {
  try {
    if (req.query.refresh === '1') {
      await deviceService.refresh();
    }
    return res.json({
      success: true,
      data: deviceService.getSnapshot(),
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/store/sensors — Live sensors + status
router.get('/sensors', (req, res) => {
  const snapshot = deviceService.getSnapshot();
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
  const snapshot = deviceService.getSnapshot();
  return res.json({
    success: true,
    controls: snapshot.controls,
  });
});

// PATCH /api/store/controls — Update controls and wait for device acknowledgement
router.patch('/controls', requireAuth, async (req, res) => {
  try {
    const actor = req.user ? req.user.username : 'api-client';
    const updated = await deviceService.patchControls(req.body || {}, actor);
    return res.json({
      success: true,
      message: 'Thiết bị đã xác nhận lệnh điều khiển',
      controls: updated,
    });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
});

// POST /api/store/actions/mute-alarm — Mute the active device alarm
router.post('/actions/mute-alarm', requireAuth, async (req, res) => {
  try {
    const actor = req.user ? req.user.username : 'api-client';
    const controls = await deviceService.triggerMuteAlarm(actor);
    return res.json({
      success: true,
      message: 'Đã gửi lệnh tắt còi báo động',
      controls,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/store/history — Device alert history
router.get('/history', (req, res) => {
  const snapshot = deviceService.getSnapshot();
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

  sendSnapshot(deviceService.getSnapshot());
  deviceService.emitter.on('update', sendSnapshot);

  req.on('close', () => {
    deviceService.emitter.off('update', sendSnapshot);
  });
});

module.exports = router;
