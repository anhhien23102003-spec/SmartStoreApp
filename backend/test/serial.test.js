const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createSerialService, encodeCommand } = require('../services/serialService');
const profile = require('../../frontend/src/config/storeProfile');

function fixture(t, commandTimeout = 1000) {
  class FakePort extends EventEmitter {
    isOpen = true;
    writes = [];
    write(text, callback) { this.writes.push(text); callback(); }
    close() { this.isOpen = false; this.emit('close'); }
  }
  const port = new FakePort(), history = [], telemetry = [], audit = [];
  const db = { getDeviceHistory: () => history, getTelemetry: () => telemetry,
    appendTelemetry: (sample) => telemetry.push(sample), addDeviceEvent: (event) => history.push(event),
    addAuditLog: (event) => audit.push(event) };
  const service = createSerialService({ createPort: () => port, portPath: 'TEST-COM', db, commandTimeout });
  service.start(); t.after(() => service.stop());
  const send = (message) => port.emit('data', Buffer.from(JSON.stringify(message) + '\n'));
  const snapshot = { type: 'snapshot', controls: { ...profile.DEFAULT_CONTROLS },
    sensors: { ...profile.DEFAULT_SENSORS, profileId: profile.PROFILE_ID, environmentValid: true,
      temperature: 30, humidity: 60, rfidReady: true, cardEnrolled: true, gasSupported: true } };
  const connect = () => send(snapshot);
  const ack = (ok, controls) => send({ type: 'ack', id: Number(port.writes.at(-1).split(' ')[1]), ok, controls });
  return { service, port, send, connect, snapshot, ack, history, telemetry, audit };
}

test('USB handles fragmented JSON, noise and oversized lines, and ignores old firmware', (t) => {
  const f = fixture(t);
  f.send({ type: 'snapshot', sensors: { profileId: 'self-service-v1' } });
  assert.equal(f.service.getSnapshot().status.deviceOnline, false);
  f.port.emit('data', Buffer.from('boot message\n' + 'x'.repeat(5000) + '\n'));
  const json = JSON.stringify(f.snapshot) + '\n';
  f.port.emit('data', Buffer.from(json.slice(0, 35)));
  assert.equal(f.service.getSnapshot().status.deviceOnline, false);
  f.port.emit('data', Buffer.from(json.slice(35)));
  assert.equal(f.service.getSnapshot().status.deviceOnline, true);
  assert.equal(f.service.getSnapshot().sensors.rfidReady, true);
  assert.equal(f.telemetry.length, 1);
  f.send({ type: 'event', event: 'CARD_DENIED', detail: 'Unknown card', uptimeSec: 12 });
  f.send({ type: 'event', event: 'INTRUDER_ALERT', detail: 'Old PIR event' });
  assert.equal(f.history.length, 1);
});

test('USB commands fit UNO 64-byte receive buffer and require physical ACK before updating UI', async (t) => {
  const f = fixture(t); f.connect();
  const result = f.service.patchControls({ lightOn: true }, 'admin');
  assert.match(f.port.writes[0], /^SET \d+ L=1\n$/);
  assert.equal(f.service.getSnapshot().controls.lightOn, false);
  f.ack(true, { ...profile.DEFAULT_CONTROLS, lightOn: true });
  assert.equal((await result).lightOn, true);
  assert.equal(f.audit.length, 1);
  const settings = { ...profile.DEFAULT_CONTROLS, tempThreshold: 49.9, humidityMin: 0.1,
    humidityMax: 99.9, alertDelaySec: 59.9 };
  const largest = encodeCommand(9999, profile.validateControls(settings));
  assert.ok(Buffer.byteLength(largest) <= 63);
  assert.match(largest, /G=0/);
  assert.equal(encodeCommand(9999, { muteAlarm: false }), 'SET 9999 M=0\n');
  // A mute request is never discarded to shrink the command.
  assert.throws(() => encodeCommand(9999, { ...profile.validateControls(settings), muteAlarm: true }), /quá dài/);
  const second = f.service.patchControls(settings);
  assert.ok(Buffer.byteLength(f.port.writes[1]) <= 63);
  f.ack(true, settings); await second;
});

test('USB rejects unavailable hardware, disabled features and invalid humidity without optimistic success', async (t) => {
  const f = fixture(t);
  await assert.rejects(f.service.patchControls({ lightOn: true }), /UNO/);
  f.connect();
  await assert.rejects(f.service.patchControls({ fanOn: true }));
  await assert.rejects(f.service.patchControls({ humidityMin: 90, humidityMax: 70 }));
  assert.equal(f.port.writes.length, 0);
  const failed = f.service.patchControls({ lightOn: true });
  f.ack(false, profile.DEFAULT_CONTROLS);
  await assert.rejects(failed, /từ chối/);
  assert.equal(f.service.getSnapshot().controls.lightOn, false);
  assert.equal(f.audit.length, 0);
});

test('USB disconnect cancels an in-flight command and marks the device offline', async (t) => {
  const f = fixture(t); f.connect();
  const pending = f.service.patchControls({ doorOpen: true });
  f.port.close();
  await assert.rejects(pending, /USB/);
  assert.equal(f.service.getSnapshot().status.deviceOnline, false);
  assert.equal(f.service.getSnapshot().controls.doorOpen, false);
});

test('missing ACK times out and never invents a changed device state', async (t) => {
  const f = fixture(t, 20); f.connect();
  await assert.rejects(f.service.patchControls({ lightOn: true }), /chưa xác nhận/);
  assert.equal(f.service.getSnapshot().controls.lightOn, false);
});

test('gas monitoring requires compatible firmware, ACK, and records a gas event', async (t) => {
  const f = fixture(t);
  f.snapshot.sensors.gasSupported = false; f.connect();
  await assert.rejects(f.service.patchControls({ gasEnabled: true }), /firmware/);
  assert.equal(f.port.writes.length, 0);
  const light = f.service.patchControls({ lightOn: true });
  f.ack(true, { ...profile.DEFAULT_CONTROLS, lightOn: true }); await light;
  f.snapshot.sensors.gasSupported = true; f.connect();
  const enable = f.service.patchControls({ gasEnabled: true });
  assert.match(f.port.writes.at(-1), /^SET \d+ G=1\n$/);
  assert.equal(f.service.getSnapshot().controls.gasEnabled, false);
  f.ack(true, { ...profile.DEFAULT_CONTROLS, gasEnabled: true }); await enable;
  f.send({ ...f.snapshot, controls: { ...profile.DEFAULT_CONTROLS, gasEnabled: true },
    sensors: { ...f.snapshot.sensors, gasReady: true, gasDetected: true, gasAlert: true } });
  assert.equal(f.service.getSnapshot().sensors.alarmLevel, 2);
  f.send({ type: 'event', event: 'GAS_ALERT', detail: 'Gas input triggered', uptimeSec: 65 });
  assert.equal(f.history.at(-1).event, 'GAS_ALERT');
});
