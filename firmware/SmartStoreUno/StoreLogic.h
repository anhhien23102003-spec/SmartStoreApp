#pragma once
#include <stdint.h>

struct StoreControls {
  bool autoMode = true, securityMode = false, lightOn = false, doorOpen = false, alertsEnabled = true;
  bool gasEnabled = false;
  float tempThreshold = 35, humidityMin = 40, humidityMax = 75, alertDelaySec = 5;
};

// Startup guard for a classroom digital gas module, not sensor calibration.
struct GasInput {
  bool started = false, ready = false;
  uint32_t since = 0;
  void update(bool enabled, uint32_t now) {
    if (!enabled) { started = ready = false; return; }
    if (!started) { started = true; since = now; }
    ready = uint32_t(now - since) >= 60000;
  }
};

struct StoreState {
  bool doorOpen = false, heatAlert = false, humidityAlert = false, accessDenied = false, alarmMuted = false;
  bool sentHeat = false, sentHumidity = false;
  bool gasAlert = false, sentGas = false, gasPending = false;
  uint32_t gasSince = 0;
  uint8_t alarmLevel = 0;
  uint32_t cardAt = 0, heatSince = 0, humiditySince = 0;
  bool cardSeen = false, heatPending = false, humidityPending = false, wasLocked = false;

  bool confirmed(bool condition, uint32_t now, uint32_t wait, bool& pending, uint32_t& since) {
    if (!condition) { pending = false; return false; }
    if (!pending) { pending = true; since = now; }
    return uint32_t(now - since) >= wait;
  }

  void scanCard(const StoreControls& c, uint32_t now, bool authorized) {
    if (!c.autoMode && !c.securityMode) return;
    if (authorized && !c.securityMode) {
      cardSeen = true; cardAt = now; accessDenied = false;
    } else {
      accessDenied = true; alarmMuted = false;
    }
  }

  void update(const StoreControls& c, uint32_t now, bool valid, float temperature, float humidity,
              bool gasReady = false, bool gasDetected = false) {
    bool previousHeat = heatAlert, previousHumidity = humidityAlert;
    bool previousGas = gasAlert;
    uint32_t wait = static_cast<uint32_t>(c.alertDelaySec * 1000);
    heatAlert = confirmed(c.alertsEnabled && valid && temperature > c.tempThreshold, now, wait, heatPending, heatSince);
    humidityAlert = confirmed(c.alertsEnabled && valid && (humidity < c.humidityMin || humidity > c.humidityMax),
                              now, wait, humidityPending, humiditySince);
    gasAlert = confirmed(c.gasEnabled && gasReady && gasDetected, now, 1000, gasPending, gasSince);
    if (c.securityMode || wasLocked != c.securityMode) cardSeen = false;
    if (wasLocked && !c.securityMode) accessDenied = false;
    doorOpen = !c.securityMode && (c.autoMode ? (cardSeen && uint32_t(now - cardAt) < 4000) : c.doorOpen);
    wasLocked = c.securityMode;
    alarmLevel = gasAlert || accessDenied ? 2 : (heatAlert || humidityAlert ? 1 : 0);
    if (alarmLevel == 0 || (heatAlert && !previousHeat) || (humidityAlert && !previousHumidity) ||
        (gasAlert && !previousGas)) alarmMuted = false;
    if (!heatAlert) sentHeat = false;
    if (!humidityAlert) sentHumidity = false;
    if (!gasAlert) sentGas = false;
  }
};
