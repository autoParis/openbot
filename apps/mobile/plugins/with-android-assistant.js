const { AndroidConfig, withAndroidManifest } = require("expo/config-plugins");

// Lets the user pick OpenBot as the default digital assistant on Android (Settings → Apps → Default
// apps → Digital assistant app). Android lists an app there when one of its activities handles
// `android.intent.action.ASSIST`. Holding the power button or the home button then starts the main
// activity with that action, and `modules/quick-actions` turns it into the "assist" quick action:
// the app opens the latest agent and starts a voice conversation.
//
// `VOICE_COMMAND` is the action of a headset or Bluetooth button that asks for the voice assistant.

const ACTIONS = ["android.intent.action.ASSIST", "android.intent.action.VOICE_COMMAND"];

function hasAction(filter, action) {
  return (filter.action ?? []).some((item) => item.$["android:name"] === action);
}

/** @type {import('expo/config-plugins').ConfigPlugin} */
const withAssistIntent = (config) =>
  withAndroidManifest(config, (config) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(config.modResults);
    activity["intent-filter"] = activity["intent-filter"] ?? [];
    for (const action of ACTIONS) {
      // `prebuild --no-clean` keeps the manifest, so the plugin adds each filter once.
      if (activity["intent-filter"].some((filter) => hasAction(filter, action))) continue;
      activity["intent-filter"].push({
        action: [{ $: { "android:name": action } }],
        category: [{ $: { "android:name": "android.intent.category.DEFAULT" } }],
      });
    }
    return config;
  });

/** @type {import('expo/config-plugins').ConfigPlugin} */
module.exports = withAssistIntent;
