const express = require('express');
const firebaseService = require('../services/firebaseService');
const storeDb = require('../services/storeDb');

const router = express.Router();

// Backwards-compatible GET /api/sensor/latest
router.get('/latest', (req, res) => {
  const { sensors, status } = firebaseService.getSnapshot();
  res.json({
    device: 'ESP32_SMART_STORE_PRO',
    ...sensors,
    esp32Online: status.esp32Online,
    receivedAt: status.lastFirebaseSyncAt,
  });
});

// Backwards-compatible GET /api/sensor/history
router.get('/history', (req, res) => {
  res.json(storeDb.getTelemetry(30));
});

module.exports = router;
