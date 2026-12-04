require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const storeDb = require('./services/storeDb');
const firebaseService = require('./services/firebaseService');

const app = express();

// Middlewares
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Expo Web build (served alongside the admin dashboard)
const expoDistDir = path.join(__dirname, '..', 'frontend', 'dist');
app.use('/app', express.static(expoDistDir));

// Health check
app.get('/api/health', (req, res) => {
  const snapshot = firebaseService.getSnapshot();
  res.json({
    status: 'ONLINE',
    app: 'Smart Store PRO Backend API',
    firebaseConnected: snapshot.status.firebaseConnected,
    esp32Online: snapshot.status.esp32Online,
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

// Khởi chạy dữ liệu cục bộ & Firebase Real-time Sync
storeDb.loadStore();

app.listen(PORT, () => {
  console.log('\n================================================');
  console.log('🚀 Smart Store PRO Backend & Web Dashboard');
  console.log(`👉 Web Dashboard : http://localhost:${PORT}`);
  console.log(`👉 Health Check  : http://localhost:${PORT}/api/health`);
  console.log(`👉 Firebase RTDB : ${process.env.FIREBASE_URL || 'default'}`);
  console.log('================================================\n');
  firebaseService.startPolling();
});
