#pragma once

struct StoreControls {
  bool autoMode = true, securityMode = false, lightOn = false, doorOpen = false, alertsEnabled = true;
  float tempThreshold = 35, humidityMin = 40, humidityMax = 80, alertDelaySec = 5;
};

struct StoreState {
  bool doorOpen = false, heatAlert = false, humidityAlert = false, intruderAlert = false, alarmMuted = false;
  bool sentHeat = false, sentHumidity = false, sentIntruder = false;
  int alarmLevel = 0;
  unsigned long lastMotion = 0, heatSince = 0, humiditySince = 0;
  bool motionSeen = false, heatPending = false, humidityPending = false, wasProtected = false;

  bool confirmed(bool condition, unsigned long now, unsigned long wait, bool& pending, unsigned long& since) {
    if (!condition) { pending = false; return false; }
    if (!pending) { pending = true; since = now; }
    return now - since >= wait;
  }

  void update(const StoreControls& c, unsigned long now, bool motion, bool valid, float temperature, float humidity) {
    bool previousHeat = heatAlert, previousHumidity = humidityAlert, previousIntruder = intruderAlert;
    unsigned long wait = static_cast<unsigned long>(c.alertDelaySec * 1000);
    heatAlert = confirmed(c.alertsEnabled && valid && temperature > c.tempThreshold, now, wait, heatPending, heatSince);
    humidityAlert = confirmed(c.alertsEnabled && valid && (humidity < c.humidityMin || humidity > c.humidityMax),
                              now, wait, humidityPending, humiditySince);
    // Latch theft until protection is disabled; muting only silences the buzzer.
    intruderAlert = c.securityMode && (intruderAlert || motion);
    if (c.securityMode || wasProtected != c.securityMode) motionSeen = false;
    if (!c.securityMode && motion) { lastMotion = now; motionSeen = true; }
    doorOpen = !c.securityMode && (c.autoMode ? (motion || (motionSeen && now - lastMotion < 4000)) : c.doorOpen);
    wasProtected = c.securityMode;
    alarmLevel = intruderAlert ? 2 : (heatAlert || humidityAlert ? 1 : 0);
    if (alarmLevel == 0 || (heatAlert && !previousHeat) || (humidityAlert && !previousHumidity) ||
        (intruderAlert && !previousIntruder)) alarmMuted = false;
    if (!heatAlert) sentHeat = false;
    if (!humidityAlert) sentHumidity = false;
    if (!intruderAlert) sentIntruder = false;
  }
};
