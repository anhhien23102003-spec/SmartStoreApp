require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const storeDb = require('./services/storeDb');
const deviceService = require('./services/deviceService');

const app = express();

// Middlewares
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/store-profile.js', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'frontend', 'src', 'config', 'storeProfile.js'));
});

// Expo Web build (served alongside the admin dashboard)
const expoDistDir = path.join(__dirname, '..', 'frontend', 'dist');
app.use('/app', express.static(expoDistDir));

// Health check
app.get('/api/health', (req, res) => {
  const snapshot = deviceService.getSnapshot();
  res.json({
    status: 'ONLINE',
    app: 'Smart Store UNO Backend API',
    transport: snapshot.status.transport,
    serialPort: snapshot.status.serialPort,
    deviceName: snapshot.status.deviceName,
    transportConnected: snapshot.status.transportConnected,
    deviceOnline: snapshot.status.deviceOnline,
    timestamp: new Date().toISOString(),
  });
});

// API Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/store', require('./routes/store'));
app.use('/api/sensor', require('./routes/sensor'));

app.get('/app', (req, res) => {
  return res.sendFile(path.join(expoDistDir, 'index.html'));
});

app.get('/app/*', (req, res) => {
  return res.sendFile(path.join(expoDistDir, 'index.html'));
});

// Fallback to Web Dashboard SPA
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ success: false, message: 'API endpoint không tồn tại' });
  }
  return res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const PORT = process.env.PORT || 5000;

// Local store and hardware connection
storeDb.loadStore();

app.listen(PORT, () => {
  console.log('\n================================================');
  console.log('🚀 Smart Store PRO Backend & Web Dashboard');
  console.log(`👉 Web Dashboard : http://localhost:${PORT}`);
  console.log(`👉 Health Check  : http://localhost:${PORT}/api/health`);
  console.log(`👉 Device : ${process.env.DEVICE_TRANSPORT || 'serial'} | ${process.env.SERIAL_PORT || 'Chưa chọn COM'}`);
  console.log('================================================\n');
  deviceService.start();
});
