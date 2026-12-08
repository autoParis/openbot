import { Canvas, LinearGradient, Rect, vec } from "@shopify/react-native-skia";
import { Typography } from "heroui-native";
import { useThemeColor } from "heroui-native/hooks";
import X from "lucide-react-native/icons/x";
import { type ReactNode, useEffect } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import type { VoicePalette } from "@/features/chat/model/voice-palette";
import { useText } from "@/shared/lib/text";

export const ISLAND_HEIGHT = 64;
export const ISLAND_LINE_GAP = 10;
export const ISLAND_LINE_HEIGHT = 2;
const BUTTON = 40;
const LINE_WIDTH = 120;
const LINE_IDLE_ALPHA = 0.3;
const LINE_IDLE_SCALE = 0.7;
const LINE_MAX_SCALE = 1.5;
const NEUTRAL: readonly [number, number, number] = [1, 1, 1];
const PULSE_MS = 700;

function rgba([r, g, b]: readonly [number, number, number], alpha: number): string {
  return `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, ${alpha})`;
}

function PulseDot({ color }: { color: string }) {
  const pulse = useSharedValue(0.35);
  useEffect(() => {
    pulse.set(withRepeat(withTiming(1, { duration: PULSE_MS }), -1, true));
  }, [pulse]);
  const style = useAnimatedStyle(() => ({ opacity: pulse.get() }));
  return <Animated.View style={[{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }, style]} />;
}

export function IslandLine({ palette, level }: { palette: VoicePalette | null; level: SharedValue<number> | null }) {
  const color = palette?.[1] ?? NEUTRAL;
  const lineStyle = useAnimatedStyle(() => {
    const amount = Math.min(1, Math.max(0, level?.get() ?? 0));
    return {
      opacity: LINE_IDLE_ALPHA + (1 - LINE_IDLE_ALPHA) * amount,
      transform: [{ scaleX: LINE_IDLE_SCALE + (LINE_MAX_SCALE - LINE_IDLE_SCALE) * amount }],
    };
  });
  return (
    <Animated.View pointerEvents="none" style={lineStyle}>
      <Canvas style={{ width: LINE_WIDTH, height: ISLAND_LINE_HEIGHT }}>
        <Rect x={0} y={0} width={LINE_WIDTH} height={ISLAND_LINE_HEIGHT}>
          <LinearGradient
            start={vec(0, 0)}
            end={vec(LINE_WIDTH, 0)}
            colors={[rgba(color, 0), rgba(color, 1), rgba(color, 0)]}
          />
        </Rect>
      </Canvas>
    </Animated.View>
  );
}

export function IslandFrame({
  label,
  onLongPress,
  children,
}: {
  label: string;
  onLongPress: () => void;
  children: ReactNode;
}) {
  const background = String(useThemeColor("default"));
  return (
    <Pressable
      accessibilityLabel={label}
      onLongPress={onLongPress}
      style={{
        flex: 1,
        borderRadius: ISLAND_HEIGHT / 2,
        borderCurve: "continuous",
        overflow: "hidden",
        backgroundColor: background,
        elevation: 14,
      }}
    >
      {children}
    </Pressable>
  );
}

export function AssistIslandWaiting({ onClose }: { onClose: () => void }) {
  const { t } = useText();
  const text = String(useThemeColor("foreground"));
  return (
    <View
      accessibilityRole="toolbar"
      style={[
        StyleSheet.absoluteFill,
        { flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 20, paddingRight: 12 },
      ]}
    >
      <PulseDot color={text} />
      <Typography.Paragraph numberOfLines={1} type="body-sm" style={{ flex: 1, color: text, fontWeight: "600" }}>
        {t("mobile.settings.assistAgent.starting")}
      </Typography.Paragraph>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("mobile.chat.liveVoice.end")}
        hitSlop={4}
        onPress={onClose}
        style={({ pressed }) => ({
          width: BUTTON,
          height: BUTTON,
          borderRadius: BUTTON / 2,
          alignItems: "center",
          justifyContent: "center",
          transform: [{ scale: pressed ? 0.96 : 1 }],
        })}
      >
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { borderRadius: BUTTON / 2, backgroundColor: text, opacity: 0.16 }]}
        />
        <X color={text} size={19} strokeWidth={2} />
      </Pressable>
    </View>
  );
}
