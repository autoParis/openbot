const { AndroidConfig, withAndroidManifest, withAndroidStyles } = require("expo/config-plugins");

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

// The window starts see-through, so the assistant panel shows over the app the user is in.
// `modules/quick-actions` makes it opaque again for a normal start (`Activity.setTranslucent`).
const TRANSLUCENT_STYLES = ["AppTheme", "Theme.App.SplashScreen"];
const TRANSLUCENT_ITEMS = {
  "android:windowIsTranslucent": "true",
  "android:windowBackground": "@android:color/transparent",
};

/** @type {import('expo/config-plugins').ConfigPlugin} */
const withTranslucentWindow = (config) =>
  withAndroidStyles(config, (config) => {
    for (const style of config.modResults.resources.style ?? []) {
      if (!TRANSLUCENT_STYLES.includes(style.$.name)) continue;
      style.item = style.item ?? [];
      for (const [name, value] of Object.entries(TRANSLUCENT_ITEMS)) {
        const existing = style.item.find((item) => item.$.name === name);
        if (existing) existing._ = value;
        else style.item.push({ $: { name }, _: value });
      }
    }
    return config;
  });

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
module.exports = (config) => withTranslucentWindow(withAssistIntent(config));
