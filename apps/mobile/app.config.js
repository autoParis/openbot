const { existsSync } = require("node:fs");
const { join } = require("node:path");

// Android notifications come through Firebase Cloud Messaging, which needs the Firebase file of the
// app. The file is optional, so the app builds before the Firebase project exists, and such a build
// gets no notifications on Android. The file has public identifiers only; the account service has the
// key that sends.
const GOOGLE_SERVICES_FILE = "./google-services.json";

// `OPENBOT_ANDROID_SIDE_BY_SIDE=1` builds a test app that installs next to the store app: another
// package, another name, no Firebase file (it names the store package only) and no over-the-air
// updates (they are for the store app). `.github/workflows/android-test-apk.yml` uses it.
const SIDE_BY_SIDE = process.env.OPENBOT_ANDROID_SIDE_BY_SIDE === "1";

/** @param {{ config: import('expo/config').ExpoConfig }} context */
module.exports = ({ config }) => {
  if (SIDE_BY_SIDE) {
    return {
      ...config,
      name: "OpenBot Test",
      android: {
        ...config.android,
        package: `${config.android?.package ?? "run.openbot.mobile"}.test`,
        versionCode: Number(process.env.OPENBOT_ANDROID_VERSION_CODE) || config.android?.versionCode,
      },
      updates: { ...config.updates, enabled: false },
    };
  }
  return existsSync(join(__dirname, GOOGLE_SERVICES_FILE))
    ? { ...config, android: { ...config.android, googleServicesFile: GOOGLE_SERVICES_FILE } }
    : config;
};
