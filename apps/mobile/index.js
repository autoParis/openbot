import "expo-router/entry";
import { App } from "expo-router/build/qualified-entry";
import { createElement } from "react";
import { AppRegistry } from "react-native";
import { useAppRoot } from "./src/features/quick-actions/model/app-root";
import { endAssistSurface, startAssistSurface } from "./src/features/quick-actions/model/assist-overlay";

function MainRoot(props) {
  return useAppRoot("main") ? createElement(App, props) : null;
}

function AssistRoot(props) {
  return useAppRoot("assist", startAssistSurface, endAssistSurface) ? createElement(App, props) : null;
}

AppRegistry.registerComponent("main", () => MainRoot);
AppRegistry.registerComponent("OpenBotAssist", () => AssistRoot);
