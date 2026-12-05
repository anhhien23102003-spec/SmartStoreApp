const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const vm = require('node:vm');
const profile = require('../../frontend/src/config/storeProfile');

test('disabled features cannot be re-enabled by stale clients or Firebase state', () => {
  for (const key of ['fanOn', 'gasThreshold', 'welcomeChime', 'resetCounter']) {
    assert.throws(() => profile.validateControls({ [key]: true }));
    assert.equal(Object.hasOwn(profile.normalizeControls({ [key]: true }), key), false);
  }
  const sensors = profile.normalizeSensors({ gasLevel: 4000, fireAlert: true, alarmLevel: 3 });
  assert.equal(sensors.alarmLevel, 0);
  assert.equal(sensors.environmentValid, false);
  assert.equal(Object.hasOwn(sensors, 'gasLevel'), false);
  assert.deepEqual(profile.normalizeHistory({ old: { event: 'FIRE_ALERT' }, active: { event: 'HUMIDITY_ALERT' } }).map((item) => item.id), ['active']);
});

test('lights are independent; protection blocks opening; manual door commands disable AUTO', () => {
  assert.deepEqual(profile.validateControls({ lightOn: true }), { lightOn: true });
  assert.deepEqual(profile.validateControls({ doorOpen: true }), { doorOpen: true, autoMode: false });
  assert.deepEqual(profile.validateControls({ securityMode: true }), { securityMode: true, doorOpen: false });
  const protectedCommand = profile.validateControls({ securityMode: true });
  assert.deepEqual(profile.validateControls(protectedCommand), protectedCommand);
  assert.throws(() => profile.validateControls({ doorOpen: true }, { ...profile.DEFAULT_CONTROLS, securityMode: true }));
  assert.deepEqual(profile.validateControls({ securityMode: false, doorOpen: true }, { ...profile.DEFAULT_CONTROLS, securityMode: true }),
    { securityMode: false, doorOpen: true, autoMode: false });
});

test('gas data stays unknown until supported and ready, independently of DHT', () => {
  assert.equal(profile.DEFAULT_CONTROLS.gasEnabled, false);
  assert.deepEqual(profile.validateControls({ gasEnabled: true }), { gasEnabled: true });
  assert.throws(() => profile.validateControls({ gasEnabled: 1 }));
  const input = { profileId: profile.PROFILE_ID, gasSupported: true, gasReady: true,
    gasDetected: true, gasAlert: true, environmentValid: false };
  const triggered = profile.normalizeSensors(input);
  assert.equal(triggered.alarmLevel, 2);
  assert.deepEqual(profile.activeAlarms(triggered), ['GAS_ALERT']);
  for (const patch of [{ gasSupported: false }, { gasReady: false }, { gasDetected: null }, { profileId: 'old' }]) {
    const invalid = profile.normalizeSensors({ ...input, ...patch });
    assert.equal(invalid.gasAlert, false);
    assert.equal(invalid.gasDetected, null);
    assert.equal(invalid.alarmLevel, 0);
  }
  assert.equal(profile.normalizeSensors({ ...input, gasDetected: false }).gasAlert, false);
  assert.match(profile.gasStatus(triggered, { gasEnabled: true }, false), /Chờ UNO/);
  assert.match(profile.gasStatus(triggered, { gasEnabled: false }, true), /Chưa bật/);
  assert.match(profile.gasStatus({ ...triggered, gasReady: false }, { gasEnabled: true }, true), /60 giây/);
  assert.deepEqual(profile.normalizeHistory({ gas: { event: 'GAS_ALERT' } }).map((item) => item.event), ['GAS_ALERT']);
});

test('reject invalid humidity intervals and thresholds before sending any command', () => {
  for (const values of [{ humidityMin: 90, humidityMax: 80 }, { humidityMin: 80 },
    { humidityMax: 40 }, { humidityMax: Infinity }, { tempThreshold: null }, { alertDelaySec: 0 }, { lightOn: 'true' }]) {
    assert.throws(() => profile.validateControls(values));
  }
  assert.equal(profile.normalizeSensors({ temperature: null }).temperature, null);
  assert.equal(profile.normalizeSensors({ humidity: NaN }).humidity, null);
  assert.deepEqual(profile.activeAlarms({ heatAlert: true, humidityAlert: true, accessDenied: true }),
    ['HEAT_ALERT', 'HUMIDITY_ALERT', 'CARD_DENIED']);
});

test('app does not bypass backend rejection by writing directly to Firebase', async () => {
  const calls = [];
  const code = fs.readFileSync(path.join(__dirname, '../../frontend/src/services/api.js'), 'utf8')
    .replace(/^import .*;\r?\n/gm, '').replace(/export /g, '') + '\nglobalThis.api = { updateControls };';
  const context = {
    ...profile, Constants: {}, URL, AbortController, setTimeout, clearTimeout,
    fetch: async (url) => { calls.push(url); return { ok: false, status: 401, json: async () => ({ message: 'Expired token' }) }; },
  };
  vm.runInNewContext(code, context);
  await assert.rejects(context.api.updateControls({ lightOn: true }), /Expired token/);
  assert.equal(calls.length, 1);
  assert.match(calls[0], /api\/store\/controls/);
});

test('HTTP API supports the selected controls, rejects disabled actions and streams humidity', async (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'smartstore-tests-'));
  const cloud = { controls: { ...profile.DEFAULT_CONTROLS, fanOn: true },
    sensors: { ...profile.DEFAULT_SENSORS, profileId: profile.PROFILE_ID, uptimeSec: 10,
      temperature: 36, humidity: 90, environmentValid: true, humidityAlert: true },
    history: { old: { event: 'FIRE_ALERT' }, humidity: { event: 'HUMIDITY_ALERT', detail: '90%' } } };
  let writes = 0;
  const firebase = http.createServer(async (req, res) => {
    if (req.method === 'PATCH') {
      let body = ''; for await (const chunk of req) body += chunk;
      Object.assign(cloud.controls, JSON.parse(body)); writes += 1;
    }
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(req.url === '/smart_store.json' ? cloud : cloud.controls));
  });
  await new Promise((resolve) => firebase.listen(0, '127.0.0.1', resolve));
  const portFinder = http.createServer();
  await new Promise((resolve) => portFinder.listen(0, '127.0.0.1', resolve));
  const port = portFinder.address().port;
  await new Promise((resolve) => portFinder.close(resolve));
  const child = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), windowsHide: true,
    env: { ...process.env, PORT: String(port), DEVICE_TRANSPORT: 'firebase', FIREBASE_URL: 'http://127.0.0.1:' + firebase.address().port,
      FIREBASE_POLL_MS: '60000', SMART_STORE_DATA_DIR: temp, JWT_SECRET: 'local-test-only' }, stdio: 'pipe' });
  let output = ''; child.stdout.on('data', (chunk) => { output += chunk; }); child.stderr.on('data', (chunk) => { output += chunk; });
  t.after(async () => {
    if (child.exitCode === null) { const done = new Promise((resolve) => child.once('exit', resolve)); child.kill(); await done; }
    firebase.closeAllConnections(); await new Promise((resolve) => firebase.close(resolve));
    assert.equal(path.dirname(temp), os.tmpdir());
    assert.ok(path.basename(temp).startsWith('smartstore-tests-'));
    fs.rmSync(temp, { recursive: true });
  });
  const base = 'http://127.0.0.1:' + port;
  let ready = false;
  for (let attempt = 0; attempt < 500; attempt++) {
    try { await fetch(base + '/api/health'); ready = true; break; }
    catch { await new Promise((resolve) => setTimeout(resolve, 30)); }
  }
  assert.ok(ready, output);
  const login = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'admin123' }) });
  const { token } = await login.json(); assert.ok(token);
  const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };
  const command = (payload) => fetch(base + '/api/store/controls', { method: 'PATCH', headers, body: JSON.stringify(payload) });
  const dashboard = await (await fetch(base + '/api/store/dashboard?refresh=1')).json();
  assert.equal(dashboard.data.sensors.humidityAlert, true);
  assert.equal(dashboard.data.status.firmwareCompatible, true);
  assert.equal(dashboard.data.controls.fanOn, undefined);
  assert.equal(dashboard.data.history.length, 1);
  assert.equal((await command({ humidityMin: 30, humidityMax: 85 })).status, 200);
  assert.equal(cloud.controls.humidityMax, 85);
  assert.equal((await command({ securityMode: true })).status, 200);
  assert.equal(cloud.controls.doorOpen, false);
  assert.equal((await command({ doorOpen: true })).status, 400);
  const before = writes;
  assert.equal((await command({ fanOn: true })).status, 400);
  assert.equal(writes, before);
  assert.equal((await fetch(base + '/api/store/actions/reset-counter', { method: 'POST', headers })).status, 404);
  assert.equal((await fetch(base + '/api/auth/users', { headers })).status, 404);
  assert.equal((await fetch(base + '/api/store/controls', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{"lightOn":true}' })).status, 401);
  const controller = new AbortController();
  const stream = await fetch(base + '/api/store/stream', { signal: controller.signal });
  const reader = stream.body.getReader();
  const first = new TextDecoder().decode((await reader.read()).value);
  assert.match(first, /"humidityAlert":true/);
  controller.abort();
});
