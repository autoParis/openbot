import { useEffect, useRef, useState } from "react";
import { BackHandler, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useText } from "@/shared/lib/text";
import {
  finishAssistOverlay,
  noteAssist,
  openAssistInApp,
  switchAssistAgent,
  useAssistOverlay,
} from "../model/assist-overlay";
import { type AssistChoice, useAssistAgent } from "../model/recent-agents";
import { AssistCarousel } from "./assist-carousel";
import {
  AssistIsland,
  AssistIslandWaiting,
  ISLAND_HEIGHT,
  ISLAND_LINE_GAP,
  ISLAND_LINE_HEIGHT,
  IslandFrame,
  IslandLine,
} from "./assist-island";

const ISLAND_MARGIN = 28;
const START_TIMEOUT_MS = 15_000;
const BACKDROP = "rgba(0, 0, 0, 0.4)";
const ISLAND_SIDE = 24;
const ISLAND_MAX_WIDTH = 380;
const CAROUSEL_GAP = 24;

function withoutName(title: string, name: string): string {
  const prefix = `${name} · `;
  return name && title.startsWith(prefix) ? title.slice(prefix.length) : title;
}

export function AssistOverlay() {
  const { t } = useText();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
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
  const islandWidth = Math.min(width - insets.left - insets.right - ISLAND_SIDE * 2, ISLAND_MAX_WIDTH);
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
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: islandBottom + ISLAND_HEIGHT + ISLAND_LINE_GAP + ISLAND_LINE_HEIGHT + CAROUSEL_GAP,
          }}
        >
          <AssistCarousel choices={choices} index={index} onSelect={switchAssistAgent} />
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
        <View style={{ width: islandWidth, height: ISLAND_HEIGHT }}>
          <IslandFrame label={t("mobile.settings.assistAgent.openApp")} onLongPress={openAssistInApp}>
            {entry ? (
              <AssistIsland
                key={entry.agentId}
                voice={entry.voice}
                status={withoutName(entry.voice.bar.title, current?.name ?? "")}
                palette={entry.palette}
              />
            ) : (
              <AssistIslandWaiting key="waiting" onClose={close} />
            )}
          </IslandFrame>
        </View>
        <IslandLine palette={entry?.palette ?? null} level={entry?.voice.level ?? null} />
      </View>
    </View>
  );
}
