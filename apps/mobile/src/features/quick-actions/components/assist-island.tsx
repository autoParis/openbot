import { Canvas, LinearGradient, RadialGradient, Rect, vec } from "@shopify/react-native-skia";
import { Spinner, Typography } from "heroui-native";
import Mic from "lucide-react-native/icons/mic";
import MicOff from "lucide-react-native/icons/mic-off";
import Square from "lucide-react-native/icons/square";
import X from "lucide-react-native/icons/x";
import { type ReactNode, useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  ReduceMotion,
  type SharedValue,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import type { ComposerVoice } from "@/features/chat/components/composer-voice";
import type { VoicePalette } from "@/features/chat/model/voice-palette";
import { useText } from "@/shared/lib/text";

export const ISLAND_HEIGHT = 56;
export const ISLAND_LINE_GAP = 10;
export const ISLAND_LINE_HEIGHT = 2;
const ISLAND_COLOR = "#000000";
const ISLAND_EDGE = "rgba(255, 255, 255, 0.10)";
const TEXT = "#FAFAFA";
const MUTED_TEXT = "rgba(250, 250, 250, 0.5)";
const ICON = "#A1A1AA";
const CLOSE_FILL = "#FAFAFA";
const CLOSE_GLYPH = "#0B0D0F";
const DIVIDER = "rgba(255, 255, 255, 0.14)";
const BUTTON = 40;
const GLOW_RADIUS = 110;
const GLOW_ALPHA = 0.34;
const LINE_WIDTH = 120;
const LINE_IDLE_ALPHA = 0.3;
const LINE_IDLE_SCALE = 0.7;
const LINE_MAX_SCALE = 1.5;
const NEUTRAL: readonly [number, number, number] = [1, 1, 1];
const BARS = [
  { id: "b1", weight: 0.35 },
  { id: "b2", weight: 0.65 },
  { id: "b3", weight: 1 },
  { id: "b4", weight: 0.6 },
  { id: "b5", weight: 0.4 },
] as const;
const BAR_WIDTH = 3;
const BAR_MAX = 18;
const BAR_MIN = 4;
const IDLE_MS = 900;
const PULSE_MS = 700;
const FADE_MS = 240;
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

function rgba([r, g, b]: readonly [number, number, number], alpha: number): string {
  return `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, ${alpha})`;
}

function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function useSeconds(): number {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);
  return seconds;
}

function VoiceBar({
  level,
  idle,
  weight,
  color,
}: {
  level: SharedValue<number>;
  idle: SharedValue<number>;
  weight: number;
  color: string;
}) {
  const style = useAnimatedStyle(() => {
    const voice = Math.min(1, level.get() * 1.4);
    const rest = 0.25 + 0.15 * idle.get() * weight;
    return { height: BAR_MIN + (BAR_MAX - BAR_MIN) * weight * Math.max(rest, voice) };
  });
  return <Animated.View style={[{ width: BAR_WIDTH, borderRadius: BAR_WIDTH, backgroundColor: color }, style]} />;
}

function VoiceBars({ level, color }: { level: SharedValue<number>; color: string }) {
  const idle = useSharedValue(0);
  useEffect(() => {
    idle.set(withRepeat(withTiming(1, { duration: IDLE_MS }), -1, true));
  }, [idle]);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ flexDirection: "row", alignItems: "center", gap: 3, height: BAR_MAX }}
    >
      {BARS.map(({ id, weight }) => (
        <VoiceBar key={id} level={level} idle={idle} weight={weight} color={color} />
      ))}
    </View>
  );
}

function PulseDot({ color }: { color: string }) {
  const pulse = useSharedValue(0.35);
  useEffect(() => {
    pulse.set(withRepeat(withTiming(1, { duration: PULSE_MS }), -1, true));
  }, [pulse]);
  const style = useAnimatedStyle(() => ({ opacity: pulse.get() }));
  return <Animated.View style={[{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }, style]} />;
}

function IslandButton({
  label,
  fill,
  disabled = false,
  busy = false,
  onPress,
  children,
}: {
  label: string;
  fill: string;
  disabled?: boolean;
  busy?: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => ({
        width: BUTTON,
        height: BUTTON,
        borderRadius: BUTTON / 2,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: fill,
        opacity: disabled ? 0.4 : 1,
        transform: [{ scale: pressed ? 0.94 : 1 }],
      })}
    >
      {children}
    </Pressable>
  );
}

function Glow({
  width,
  color,
  level,
}: {
  width: number;
  color: readonly [number, number, number];
  level?: SharedValue<number>;
}) {
  const opacity = useDerivedValue(() => 0.75 + 0.25 * Math.min(1, (level?.get() ?? 0) * 1.4));
  return (
    <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Rect x={0} y={0} width={width} height={ISLAND_HEIGHT} opacity={opacity}>
        <RadialGradient
          c={vec(Math.min(width * 0.22, 70), ISLAND_HEIGHT / 2)}
          r={GLOW_RADIUS}
          colors={[rgba(color, GLOW_ALPHA), rgba(color, 0)]}
        />
      </Rect>
    </Canvas>
  );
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
  return (
    <Pressable
      accessibilityLabel={label}
      onLongPress={onLongPress}
      style={{
        flex: 1,
        borderRadius: ISLAND_HEIGHT / 2,
        overflow: "hidden",
        backgroundColor: ISLAND_COLOR,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: ISLAND_EDGE,
        elevation: 14,
      }}
    >
      {children}
    </Pressable>
  );
}

function Layer({
  palette,
  level,
  children,
}: {
  palette: VoicePalette | null;
  level?: SharedValue<number>;
  children: ReactNode;
}) {
  const [width, setWidth] = useState(0);
  const shown = useSharedValue(0);
  useEffect(() => {
    shown.set(withTiming(1, { duration: FADE_MS, easing: EASE_OUT, reduceMotion: ReduceMotion.System }));
  }, [shown]);
  const style = useAnimatedStyle(() => ({ opacity: shown.get() }));
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, style]}
      onLayout={({ nativeEvent }) => setWidth(Math.round(nativeEvent.layout.width))}
    >
      {width > 0 ? <Glow width={width} color={palette?.[1] ?? NEUTRAL} level={level} /> : null}
      <View
        accessibilityRole="toolbar"
        style={{ flex: 1, flexDirection: "row", alignItems: "center", paddingLeft: 20, paddingRight: 8, gap: 14 }}
      >
        {children}
      </View>
    </Animated.View>
  );
}

function CloseButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <IslandButton label={label} fill={CLOSE_FILL} onPress={onPress}>
      <X color={CLOSE_GLYPH} size={18} strokeWidth={2.2} />
    </IslandButton>
  );
}

export function AssistIslandWaiting({ onClose }: { onClose: () => void }) {
  const { t } = useText();
  return (
    <Layer palette={null}>
      <PulseDot color={TEXT} />
      <Typography.Paragraph numberOfLines={1} type="body-sm" style={{ flex: 1, color: TEXT, fontWeight: "600" }}>
        {t("mobile.settings.assistAgent.starting")}
      </Typography.Paragraph>
      <CloseButton label={t("mobile.chat.liveVoice.end")} onPress={onClose} />
    </Layer>
  );
}

export function AssistIsland({
  voice,
  status,
  palette,
}: {
  voice: ComposerVoice;
  status: string;
  palette: VoicePalette;
}) {
  const { t } = useText();
  const seconds = useSeconds();
  const hint = t("mobile.chat.liveVoice.speakNow");
  const caption = voice.bar.caption && voice.bar.caption !== hint ? voice.bar.caption : clock(seconds);
  const color = rgba(palette[1], 1);
  const replying = voice.trailing.enabled;
  return (
    <Layer palette={palette} level={voice.level}>
      <VoiceBars level={voice.level} color={color} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Typography.Paragraph numberOfLines={1} type="body-sm" style={{ color: TEXT, fontWeight: "600" }}>
          {status}
        </Typography.Paragraph>
        <Typography.Paragraph
          numberOfLines={1}
          type="body-xs"
          accessibilityLiveRegion="polite"
          style={{ color: MUTED_TEXT, fontVariant: ["tabular-nums"] }}
        >
          {caption}
        </Typography.Paragraph>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <View style={{ width: StyleSheet.hairlineWidth * 2, height: 22, backgroundColor: DIVIDER, marginRight: 4 }} />
        {replying ? (
          <IslandButton label={voice.trailing.label} fill="transparent" onPress={voice.trailing.onPress}>
            <Square color={ICON} fill={ICON} size={12} strokeWidth={2} />
          </IslandButton>
        ) : null}
        <IslandButton
          label={voice.center.label}
          fill="transparent"
          disabled={!voice.center.pressable}
          busy={voice.center.busy}
          onPress={voice.center.onPress}
        >
          {voice.center.glyph === "spinner" ? (
            <Spinner size="sm" color={ICON} />
          ) : voice.center.glyph === "micOff" ? (
            <MicOff color={ICON} size={19} strokeWidth={1.8} />
          ) : (
            <Mic color={ICON} size={19} strokeWidth={1.8} />
          )}
        </IslandButton>
        <CloseButton label={voice.leading.label} onPress={voice.leading.onPress} />
      </View>
    </Layer>
  );
}
