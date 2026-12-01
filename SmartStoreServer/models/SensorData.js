const mongoose = require('mongoose');

const SensorDataSchema = new mongoose.Schema(
  {
    device: { type: String, required: true },
    temperature: { type: Number, required: true },
    humidity: { type: Number, required: true },
    doorStatus: { type: String, enum: ['OPEN', 'CLOSED'], default: 'CLOSED' },
    receivedAt: { type: Date, default: Date.now }
  }
);

module.exports = mongoose.model('SensorData', SensorDataSchema);
