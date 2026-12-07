import { Typography } from "heroui-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, PanResponder, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BloubAvatarPreview } from "@/features/agents/components/bloub-avatar";
import { useText } from "@/shared/lib/text";
import {
  finishAssistOverlay,
  noteAssist,
  openAssistInApp,
  switchAssistAgent,
  useAssistOverlay,
} from "../model/assist-overlay";
import { type AssistChoice, useAssistAgent } from "../model/recent-agents";
import {
  AssistIsland,
  AssistIslandWaiting,
  ISLAND_HEIGHT,
  ISLAND_LINE_GAP,
  ISLAND_LINE_HEIGHT,
  IslandLine,
} from "./assist-island";

const ISLAND_MARGIN = 28;
const START_TIMEOUT_MS = 15_000;
const BACKDROP = "rgba(0, 0, 0, 0.4)";
const MAIN_AVATAR = 150;
const SIDE_AVATAR = 72;
const DOT = 6;
const SWIPE_DISTANCE = 40;
const SWIPE_START = 12;
const CAROUSEL_GAP = 24;
const ON_DIM = "#ffffff";
const SHADOW = "rgba(0, 0, 0, 0.8)";

function ChoiceAvatar({ choice, size }: { choice: AssistChoice; size: number }) {
  const scope = useAssistAgent((state) => state.scope);
  if (!scope) return <View style={{ width: size, height: size }} />;
  return scope(
    <BloubAvatarPreview
      agentId={choice.agentId}
      serverId={choice.serverId}
      seed={choice.seed}
      hue={choice.hue}
      color={choice.color}
      size={size}
    />,
  );
}

function SideAgent({ choice, label }: { choice: AssistChoice | undefined; label: string }) {
  if (!choice) return <View style={{ width: SIDE_AVATAR, height: SIDE_AVATAR }} />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={() => switchAssistAgent(choice)}
      style={{ opacity: 0.55 }}
    >
      <ChoiceAvatar choice={choice} size={SIDE_AVATAR} />
    </Pressable>
  );
}

function withoutName(title: string, name: string): string {
  const prefix = `${name} · `;
  return name && title.startsWith(prefix) ? title.slice(prefix.length) : title;
}

export function AssistOverlay() {
  const { t } = useText();
  const insets = useSafeAreaInsets();
  const active = useAssistOverlay((state) => state.active);
  const closing = useAssistOverlay((state) => state.closing);
  const switches = useAssistOverlay((state) => state.switches);
  const entry = useAssistOverlay((state) => state.entry);
  const agentId = useAssistOverlay((state) => state.agentId);
  const liveChoices = useAssistAgent((state) => state.choices);
  const [pressChoices, setPressChoices] = useState<AssistChoice[] | null>(null);
  useEffect(() => {
    if (!active) setPressChoices(null);
    else if (liveChoices.length > 0) setPressChoices((frozen) => frozen ?? liveChoices);
  }, [active, liveChoices]);
  const choices = pressChoices ?? liveChoices;
  const voiceOpen = entry?.voice.open ?? false;
  const wasOpen = useRef(false);

  const found = choices.findIndex((choice) => choice.agentId === agentId);
  const index = found >= 0 ? found : agentId === null && choices.length > 0 ? 0 : -1;
  const current = index >= 0 ? choices[index] : undefined;
  const previous = index > 0 ? choices[index - 1] : undefined;
  const next = index >= 0 ? choices[index + 1] : undefined;
  const swipeTargets = useRef({ previous, next });
  swipeTargets.current = { previous, next };

  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, gesture) =>
          Math.abs(gesture.dx) > SWIPE_START && Math.abs(gesture.dx) > Math.abs(gesture.dy),
        onPanResponderRelease: (_event, gesture) => {
          const target =
            gesture.dx <= -SWIPE_DISTANCE
              ? swipeTargets.current.next
              : gesture.dx >= SWIPE_DISTANCE
                ? swipeTargets.current.previous
                : undefined;
          if (target) switchAssistAgent(target);
        },
      }),
    [],
  );

  useEffect(() => {
    if (!active || closing || !entry) {
      wasOpen.current = false;
      return;
    }
    if (voiceOpen) {
      if (!wasOpen.current) noteAssist("voice open");
      wasOpen.current = true;
    } else if (wasOpen.current) finishAssistOverlay();
  }, [active, closing, voiceOpen, entry]);

  useEffect(() => {
    if (!active || closing) return;
    const timer = setTimeout(() => {
      if (useAssistOverlay.getState().entry?.voice.open) return;
      noteAssist(`voice did not open in time after ${switches} switches`);
      openAssistInApp();
    }, START_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [active, closing, switches]);

  const close = () => {
    if (useAssistOverlay.getState().closing) return;
    const shown = useAssistOverlay.getState().entry;
    if (shown?.voice.open) shown.voice.leading.onPress();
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
  const talkTo = (choice: AssistChoice | undefined) =>
    choice ? t("mobile.settings.assistAgent.talkTo", { name: choice.name }) : "";
  const islandBottom = insets.bottom + ISLAND_MARGIN;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={closing ? "none" : "auto"}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("mobile.chat.liveVoice.end")}
        style={[StyleSheet.absoluteFill, { backgroundColor: BACKDROP }]}
        onPress={close}
      />
      {current ? (
        <View
          {...swipe.panHandlers}
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: islandBottom + ISLAND_HEIGHT + ISLAND_LINE_GAP + ISLAND_LINE_HEIGHT + CAROUSEL_GAP,
            alignItems: "center",
            gap: 12,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 20 }}>
            <SideAgent choice={previous} label={talkTo(previous)} />
            <View accessible accessibilityLabel={current.name}>
              <ChoiceAvatar choice={current} size={MAIN_AVATAR} />
            </View>
            <SideAgent choice={next} label={talkTo(next)} />
          </View>
          <Typography.Paragraph
            numberOfLines={1}
            type="body"
            style={{ color: ON_DIM, fontWeight: "600", maxWidth: 260, textShadowColor: SHADOW, textShadowRadius: 6 }}
          >
            {current.name}
          </Typography.Paragraph>
          {choices.length > 1 ? (
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{ flexDirection: "row", gap: 6 }}
            >
              {choices.map((choice, position) => (
                <View
                  key={`${choice.serverId}/${choice.agentId}`}
                  style={{
                    width: DOT,
                    height: DOT,
                    borderRadius: DOT / 2,
                    backgroundColor: ON_DIM,
                    opacity: position === index ? 1 : 0.4,
                  }}
                />
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
      <View
        style={{
          position: "absolute",
          left: insets.left + 16,
          right: insets.right + 16,
          bottom: islandBottom,
          alignItems: "center",
          gap: ISLAND_LINE_GAP,
        }}
      >
        {entry ? (
          <AssistIsland
            key={entry.agentId}
            label={t("mobile.settings.assistAgent.openApp")}
            voice={entry.voice}
            status={withoutName(entry.voice.bar.title, current?.name ?? "")}
            palette={entry.palette}
            onLongPress={openAssistInApp}
          />
        ) : (
          <AssistIslandWaiting
            label={t("mobile.settings.assistAgent.openApp")}
            onClose={close}
            onLongPress={openAssistInApp}
          />
        )}
        <IslandLine palette={entry?.palette ?? null} />
      </View>
    </View>
  );
}
