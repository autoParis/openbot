import { Typography } from "heroui-native";
import { useEffect, useRef, useState } from "react";
import { I18nManager, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  cancelAnimation,
  Extrapolation,
  interpolate,
  ReduceMotion,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { BloubAvatarPreview } from "@/features/agents/components/bloub-avatar";
import { haptics } from "@/shared/lib/haptics";
import { useText } from "@/shared/lib/text";
import { clamp, rubberBand } from "@/shared/lib/worklet-math";
import { type AssistChoice, useAssistAgent } from "../model/recent-agents";

export const MAIN_AVATAR = 150;
const SIDE_AVATAR = 72;
const SIDE_GAP = 20;
const SPACING = MAIN_AVATAR / 2 + SIDE_AVATAR / 2 + SIDE_GAP;
const SIDE_SCALE = SIDE_AVATAR / MAIN_AVATAR;
const SIDE_OPACITY = 0.55;
const FAR_SCALE = 0.3;
const DOT = 6;
const DOT_DIM = 0.4;
const RUBBER = 0.35;
const FLING = 0.15;
const SNAP = { duration: 420, dampingRatio: 0.82, reduceMotion: ReduceMotion.System } as const;
const NAME_FADE = 2.2;
const ON_DIM = "#ffffff";
const SHADOW = "rgba(0, 0, 0, 0.8)";

function ChoiceAvatar({ choice }: { choice: AssistChoice }) {
  const scope = useAssistAgent((state) => state.scope);
  if (!scope) return <View style={{ width: MAIN_AVATAR, height: MAIN_AVATAR }} />;
  return scope(
    <BloubAvatarPreview
      agentId={choice.agentId}
      serverId={choice.serverId}
      seed={choice.seed}
      hue={choice.hue}
      color={choice.color}
      size={MAIN_AVATAR}
    />,
  );
}

function Slide({
  choice,
  position,
  progress,
  direction,
  label,
  current,
  onSelect,
}: {
  choice: AssistChoice;
  position: number;
  progress: SharedValue<number>;
  direction: number;
  label: string;
  current: boolean;
  onSelect: () => void;
}) {
  const style = useAnimatedStyle(() => {
    const offset = position - progress.get();
    const distance = Math.abs(offset);
    return {
      opacity: interpolate(distance, [0, 1, 2], [1, SIDE_OPACITY, 0], Extrapolation.CLAMP),
      transform: [
        { translateX: offset * SPACING * direction },
        { scale: interpolate(distance, [0, 1, 2], [1, SIDE_SCALE, FAR_SCALE], Extrapolation.CLAMP) },
      ],
    };
  });
  return (
    <Animated.View
      accessible
      accessibilityRole={current ? undefined : "button"}
      accessibilityLabel={label}
      onAccessibilityTap={current ? undefined : onSelect}
      style={[{ position: "absolute", width: MAIN_AVATAR, height: MAIN_AVATAR }, style]}
    >
      <ChoiceAvatar choice={choice} />
    </Animated.View>
  );
}

function Dot({ position, progress }: { position: number; progress: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(Math.abs(position - progress.get()), [0, 1], [1, DOT_DIM], Extrapolation.CLAMP),
  }));
  return <Animated.View style={[{ width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: ON_DIM }, style]} />;
}

export function AssistCarousel({
  choices,
  index,
  onSelect,
}: {
  choices: AssistChoice[];
  index: number;
  onSelect: (choice: AssistChoice) => void;
}) {
  const { t } = useText();
  const last = Math.max(0, choices.length - 1);
  const direction = I18nManager.isRTL ? -1 : 1;
  const progress = useSharedValue(index);
  const dragStart = useSharedValue(index);
  const width = useSharedValue(0);
  const [shown, setShown] = useState(index);
  const latest = useRef({ choices, index, onSelect });
  latest.current = { choices, index, onSelect };

  const aim = useRef(index);
  useEffect(() => {
    if (aim.current === index) return;
    aim.current = index;
    progress.set(withSpring(index, SNAP));
  }, [index, progress]);

  const commit = (target: number) => {
    const { choices: list, index: now, onSelect: select } = latest.current;
    const choice = list[target];
    aim.current = target;
    if (!choice || target === now) return;
    select(choice);
  };

  const step = (next: number) => {
    setShown(next);
    void haptics.selection();
  };

  useAnimatedReaction(
    () => clamp(Math.round(progress.get()), 0, last),
    (next, previous) => {
      if (previous !== null && next !== previous) scheduleOnRN(step, next);
    },
  );

  const nameStyle = useAnimatedStyle(() => {
    const value = progress.get();
    return { opacity: 1 - Math.min(1, Math.abs(value - Math.round(value)) * NAME_FADE) };
  });

  const pan = Gesture.Pan()
    .maxPointers(1)
    .activeOffsetX([-10, 10])
    .failOffsetY([-14, 14])
    .onStart(() => {
      cancelAnimation(progress);
      dragStart.set(progress.get());
    })
    .onUpdate((event) => {
      progress.set(rubberBand(dragStart.get() - (event.translationX * direction) / SPACING, last, RUBBER));
    })
    .onEnd((event) => {
      const velocity = (-event.velocityX * direction) / SPACING;
      const target = clamp(Math.round(progress.get() + velocity * FLING), 0, last);
      progress.set(withSpring(target, { ...SNAP, velocity }));
      scheduleOnRN(commit, target);
    });

  const tapSide = Gesture.Tap()
    .maxDistance(10)
    .onEnd((event, success) => {
      if (!success) return;
      const half = MAIN_AVATAR / 2;
      const offset = (event.x - width.get() / 2) * direction;
      if (Math.abs(offset) < half) return;
      const target = clamp(Math.round(progress.get()) + Math.sign(offset), 0, last);
      progress.set(withSpring(target, SNAP));
      scheduleOnRN(commit, target);
    });

  const name = choices[shown]?.name ?? "";
  const talkTo = (choice: AssistChoice) => t("mobile.settings.assistAgent.talkTo", { name: choice.name });

  return (
    <View style={{ alignItems: "center", gap: 12 }}>
      <GestureDetector gesture={Gesture.Exclusive(pan, tapSide)}>
        <View
          onLayout={({ nativeEvent }) => width.set(nativeEvent.layout.width)}
          style={{ alignSelf: "stretch", height: MAIN_AVATAR, alignItems: "center" }}
        >
          {choices.map((choice, position) => (
            <Slide
              key={`${choice.serverId}/${choice.agentId}`}
              choice={choice}
              position={position}
              progress={progress}
              direction={direction}
              label={position === index ? choice.name : talkTo(choice)}
              current={position === index}
              onSelect={() => {
                progress.set(withSpring(position, SNAP));
                commit(position);
              }}
            />
          ))}
        </View>
      </GestureDetector>
      <Animated.View style={nameStyle} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Typography.Paragraph
          numberOfLines={1}
          type="body"
          style={{ color: ON_DIM, fontWeight: "600", maxWidth: 260, textShadowColor: SHADOW, textShadowRadius: 6 }}
        >
          {name}
        </Typography.Paragraph>
      </Animated.View>
      {choices.length > 1 ? (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ flexDirection: "row", gap: 6 }}
        >
          {choices.map((choice, position) => (
            <Dot key={`${choice.serverId}/${choice.agentId}`} position={position} progress={progress} />
          ))}
        </View>
      ) : null}
    </View>
  );
}
