// UNO over USB is the default for the equipment recorded in the user's video.
if (process.env.DEVICE_TRANSPORT === 'firebase') {
  const firebase = require('./firebaseService');
  module.exports = { ...firebase, start: firebase.startPolling, stop: firebase.stopPolling, refresh: firebase.syncFromFirebase };
} else {
  module.exports = require('./serialService');
}
