const express = require('express');
const deviceService = require('../services/deviceService');
const storeDb = require('../services/storeDb');

const router = express.Router();

// Backwards-compatible GET /api/sensor/latest
router.get('/latest', (req, res) => {
  const { sensors, status } = deviceService.getSnapshot();
  res.json({
    device: 'ARDUINO_UNO_SMART_STORE',
    ...sensors,
    deviceOnline: status.deviceOnline,
    receivedAt: status.lastSyncAt,
  });
});

// Backwards-compatible GET /api/sensor/history
router.get('/history', (req, res) => {
  res.json(storeDb.getTelemetry(30));
});

module.exports = router;
