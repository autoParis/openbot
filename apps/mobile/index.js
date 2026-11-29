import "expo-router/entry";
import { App } from "expo-router/build/qualified-entry";
import { AppRegistry } from "react-native";
import { startAssistSurface } from "./src/features/quick-actions/model/assist-overlay";

AppRegistry.registerComponent("OpenBotAssist", () => {
  startAssistSurface();
  return App;
});
