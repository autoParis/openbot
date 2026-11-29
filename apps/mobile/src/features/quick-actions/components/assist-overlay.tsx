import { Spinner } from "heroui-native";
import { useThemeColor } from "heroui-native/hooks";
import { useEffect, useRef } from "react";
import { BackHandler, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { VoiceCallBar } from "@/features/chat/components/voice-call-bar";
import { useText } from "@/shared/lib/text";
import { finishAssistOverlay, noteAssist, openAssistInApp, useAssistOverlay } from "../model/assist-overlay";

const PANEL_HEIGHT = 64;
const PANEL_MARGIN = 12;
const START_TIMEOUT_MS = 15_000;
const BACKDROP = "rgba(0, 0, 0, 0.12)";

export function AssistOverlay() {
  const { t } = useText();
  const insets = useSafeAreaInsets();
  const background = String(useThemeColor("background"));
  const foreground = String(useThemeColor("foreground"));
  const active = useAssistOverlay((state) => state.active);
  const entry = useAssistOverlay((state) => state.entry);
  const voiceOpen = entry?.voice.open ?? false;
  const wasOpen = useRef(false);

  useEffect(() => {
    if (!active) {
      wasOpen.current = false;
      return;
    }
    if (voiceOpen) {
      if (!wasOpen.current) noteAssist("voice open");
      wasOpen.current = true;
    } else if (wasOpen.current) finishAssistOverlay();
  }, [active, voiceOpen]);

  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => {
      if (useAssistOverlay.getState().entry?.voice.open) return;
      noteAssist("voice did not open in time");
      openAssistInApp();
    }, START_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [active]);

  const close = () => {
    const current = useAssistOverlay.getState().entry;
    if (current?.voice.open) current.voice.leading.onPress();
    else finishAssistOverlay();
  };

  useEffect(() => {
    if (!active) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      close();
      return true;
    });
    return () => subscription.remove();
  });

  if (!active) return null;
  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("mobile.chat.liveVoice.end")}
        style={[StyleSheet.absoluteFill, { backgroundColor: BACKDROP }]}
        onPress={close}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("mobile.settings.assistAgent.openApp")}
        onLongPress={openAssistInApp}
        style={{
          position: "absolute",
          left: insets.left + PANEL_MARGIN,
          right: insets.right + PANEL_MARGIN,
          bottom: insets.bottom + PANEL_MARGIN,
          height: PANEL_HEIGHT,
          borderRadius: PANEL_HEIGHT / 2,
          overflow: "hidden",
          backgroundColor: background,
          borderWidth: StyleSheet.hairlineWidth * 2,
          borderColor: foreground,
          elevation: 8,
        }}
      >
        {entry ? (
          <VoiceCallBar
            voice={entry.voice}
            bar={entry.voice.bar}
            avatar={entry.avatar}
            palette={entry.palette}
            accent={entry.accent}
          />
        ) : (
          <View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}>
            <Spinner size="sm" color={foreground} />
          </View>
        )}
      </Pressable>
    </View>
  );
}
