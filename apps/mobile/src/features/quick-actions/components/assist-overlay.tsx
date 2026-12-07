import { Typography } from "heroui-native";
import { useThemeColor } from "heroui-native/hooks";
import X from "lucide-react-native/icons/x";
import { useEffect, useRef } from "react";
import { BackHandler, Pressable, StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { VoiceCallBar } from "@/features/chat/components/voice-call-bar";
import { useText } from "@/shared/lib/text";
import { finishAssistOverlay, noteAssist, openAssistInApp, useAssistOverlay } from "../model/assist-overlay";
import { useAssistAgent } from "../model/recent-agents";

const PANEL_HEIGHT = 64;
const PANEL_MARGIN = 12;
const START_TIMEOUT_MS = 15_000;
const BACKDROP = "rgba(0, 0, 0, 0.12)";
const AVATAR_SIZE = 40;
const PULSE_MS = 700;

function AssistWaiting({ name, foreground, onClose }: { name: string; foreground: string; onClose: () => void }) {
  const { t } = useText();
  const pulse = useSharedValue(0.35);
  useEffect(() => {
    pulse.set(withRepeat(withTiming(0.8, { duration: PULSE_MS }), -1, true));
  }, [pulse]);
  const dotStyle = useAnimatedStyle(() => ({ opacity: pulse.get() }));
  return (
    <View
      style={[StyleSheet.absoluteFill, { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, gap: 8 }]}
    >
      <Animated.View
        style={[
          { width: AVATAR_SIZE, height: AVATAR_SIZE, borderRadius: AVATAR_SIZE / 2, backgroundColor: foreground },
          dotStyle,
        ]}
      />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Typography.Paragraph numberOfLines={1} type="body-sm" style={{ color: foreground, fontWeight: "600" }}>
          {name}
        </Typography.Paragraph>
        <Typography.Paragraph numberOfLines={1} type="body-xs" style={{ color: foreground, opacity: 0.7 }}>
          {t("mobile.settings.assistAgent.starting")}
        </Typography.Paragraph>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("mobile.chat.liveVoice.end")}
        onPress={onClose}
        hitSlop={8}
        style={{ width: AVATAR_SIZE, height: AVATAR_SIZE, alignItems: "center", justifyContent: "center" }}
      >
        <X color={foreground} size={19} strokeWidth={2} />
      </Pressable>
    </View>
  );
}

export function AssistOverlay() {
  const { t } = useText();
  const insets = useSafeAreaInsets();
  const background = String(useThemeColor("background"));
  const foreground = String(useThemeColor("foreground"));
  const active = useAssistOverlay((state) => state.active);
  const closing = useAssistOverlay((state) => state.closing);
  const entry = useAssistOverlay((state) => state.entry);
  const assistAgent = useAssistAgent((state) => state.agent);
  const voiceOpen = entry?.voice.open ?? false;
  const wasOpen = useRef(false);

  useEffect(() => {
    if (!active || closing) {
      wasOpen.current = false;
      return;
    }
    if (voiceOpen) {
      if (!wasOpen.current) noteAssist("voice open");
      wasOpen.current = true;
    } else if (wasOpen.current) finishAssistOverlay();
  }, [active, closing, voiceOpen]);

  useEffect(() => {
    if (!active || closing) return;
    const timer = setTimeout(() => {
      if (useAssistOverlay.getState().entry?.voice.open) return;
      noteAssist("voice did not open in time");
      openAssistInApp();
    }, START_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [active, closing]);

  const close = () => {
    if (useAssistOverlay.getState().closing) return;
    const current = useAssistOverlay.getState().entry;
    if (current?.voice.open) current.voice.leading.onPress();
    else finishAssistOverlay();
  };

  useEffect(() => {
    if (!active) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (useAssistOverlay.getState().closing) return false;
      close();
      return true;
    });
    return () => subscription.remove();
  });

  if (!active) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={closing ? "none" : "auto"}>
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
          <AssistWaiting name={assistAgent?.name ?? "OpenBot"} foreground={foreground} onClose={close} />
        )}
      </Pressable>
    </View>
  );
}
