#include <assert.h>
#include <math.h>
#include <stdio.h>
#include "../SmartStoreUno/StoreLogic.h"

int main() {
  StoreControls c;
  StoreState s;
  s.update(c, 0, true, 25, 60);
  assert(!s.doorOpen && s.alarmLevel == 0);
  // Presence without a credential cannot open this hardware's door.
  s.update(c, 100, true, 25, 60);
  assert(!s.doorOpen);
  s.scanCard(c, 100, true);
  s.update(c, 100, true, 25, 60);
  assert(s.doorOpen);
  s.update(c, 4099, true, 25, 60); assert(s.doorOpen);
  s.update(c, 4100, true, 25, 60); assert(!s.doorOpen);
  c.lightOn = true;
  s.scanCard(c, 4200, true); s.update(c, 4200, true, 25, 60);
  assert(s.doorOpen && c.autoMode);
  c.securityMode = true;
  s.update(c, 4300, true, 25, 60);
  assert(!s.doorOpen);
  s.scanCard(c, 4400, true); s.update(c, 4400, true, 25, 60);
  assert(!s.doorOpen && s.accessDenied);
  s.alarmMuted = true;
  s.update(c, 4500, true, 25, 60); assert(s.alarmMuted);
  c.securityMode = false;
  s.update(c, 4600, true, 25, 60);
  assert(!s.doorOpen && !s.accessDenied && !s.alarmMuted);
  s.scanCard(c, 4700, false); s.update(c, 4700, true, 25, 60);
  assert(s.accessDenied && !s.doorOpen && s.alarmLevel == 2);
  s.alarmMuted = true; s.scanCard(c, 4800, false);
  assert(!s.alarmMuted); // A new rejected scan reactivates sound.
  s.scanCard(c, 4900, true); s.update(c, 4900, true, 25, 60);
  assert(!s.accessDenied && s.doorOpen);
  c.autoMode = false; c.doorOpen = true;
  s.update(c, 5000, true, 25, 60); assert(s.doorOpen);
  c.securityMode = true;
  s.update(c, 5100, true, 25, 60); assert(!s.doorOpen);
  c.securityMode = false;
  s.update(c, 6000, true, 40, 78);
  s.update(c, 10999, true, 40, 78); assert(!s.heatAlert && !s.humidityAlert);
  s.update(c, 11000, true, 40, 78); assert(s.heatAlert && s.humidityAlert);
  s.alarmMuted = true; s.update(c, 11001, true, 40, 78); assert(s.alarmMuted);
  s.update(c, 11002, true, 25, 60); assert(s.alarmLevel == 0 && !s.alarmMuted);
  s.update(c, 12000, false, NAN, NAN);
  s.update(c, 22000, false, NAN, NAN); assert(!s.heatAlert && !s.humidityAlert);
  s.update(c, 23000, true, 25, 30);
  s.update(c, 28000, true, 25, 30); assert(s.humidityAlert && !s.heatAlert);
  c.alertsEnabled = false; c.autoMode = true;
  s.scanCard(c, 29000, false); s.update(c, 29000, true, 40, 78);
  assert(s.accessDenied && !s.heatAlert && !s.humidityAlert);
  // Unsigned timing remains correct when millis() wraps.
  StoreState wrap; c.securityMode = false;
  wrap.scanCard(c, UINT32_MAX - 1000, true);
  wrap.update(c, 500, true, 25, 60); assert(wrap.doorOpen);
  wrap.update(c, 3500, true, 25, 60); assert(!wrap.doorOpen);
  GasInput gas;
  StoreState g;
  StoreControls gc;
  gas.update(false, 0); assert(!gas.started && !gas.ready);
  gc.gasEnabled = true;
  gas.update(true, 100); assert(!gas.ready);
  gas.update(true, 60099); assert(!gas.ready);
  g.update(gc, 60099, false, NAN, NAN, gas.ready, true); assert(!g.gasAlert);
  gas.update(true, 60100); assert(gas.ready);
  gc.alertsEnabled = false; // Gas monitoring does not depend on DHT or its switch.
  g.update(gc, 60100, false, NAN, NAN, gas.ready, true);
  g.update(gc, 61099, false, NAN, NAN, gas.ready, true); assert(!g.gasAlert);
  g.update(gc, 61100, false, NAN, NAN, gas.ready, true); assert(g.gasAlert && g.alarmLevel == 2);
  g.sentGas = true; g.alarmMuted = true;
  g.update(gc, 61101, false, NAN, NAN, gas.ready, true); assert(g.alarmMuted && g.sentGas);
  g.update(gc, 61102, false, NAN, NAN, gas.ready, false); assert(!g.gasAlert && !g.sentGas && !g.alarmMuted);
  g.update(gc, 62000, false, NAN, NAN, true, true);
  g.update(gc, 63000, false, NAN, NAN, true, true); assert(g.gasAlert && !g.alarmMuted);
  gc.gasEnabled = false;
  g.update(gc, 63001, false, NAN, NAN, true, true); assert(!g.gasAlert);
  gas.update(false, 63001); gas.update(true, 64000); assert(!gas.ready);
  gas.update(false, 65000); gas.update(true, UINT32_MAX - 30000);
  gas.update(true, 29999); assert(gas.ready); // Warmup survives millis rollover.
  StoreState glitch; gc.gasEnabled = true;
  glitch.update(gc, 0, true, 25, 60, true, true);
  glitch.update(gc, 999, true, 25, 60, true, false);
  glitch.update(gc, 1000, true, 25, 60, true, true);
  glitch.update(gc, 1999, true, 25, 60, true, true); assert(!glitch.gasAlert);
  glitch.update(gc, 2000, true, 25, 60, true, true); assert(glitch.gasAlert);
  glitch.update(gc, 2001, true, 25, 60, false, true); assert(!glitch.gasAlert);
  puts("RFID, environment, gas startup/debounce, mute, missing input and timer rollover passed");
}
