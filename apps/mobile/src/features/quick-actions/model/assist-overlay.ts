import type { ReactNode } from "react";
import { create } from "zustand";
import type { ComposerVoice } from "@/features/chat/components/composer-voice";
import { useComposerRequest } from "@/features/chat/model/composer-requests";
import type { VoicePalette, voiceAccent } from "@/features/chat/model/voice-palette";
import { supportLog } from "@/features/support/model/support-log";
import { closeAssist, openAppFromAssist, receiveAssistLaunch, takeAssistNotes } from "../quick-actions-native";
import type { RecentAgent } from "./quick-action-items";

export interface AssistVoice {
  agentId: string;
  voice: ComposerVoice;
  avatar: ReactNode | undefined;
  palette: VoicePalette;
  accent: ReturnType<typeof voiceAccent>;
}

export const useAssistOverlay = create<{
  active: boolean;
  closing: boolean;
  switches: number;
  entry: AssistVoice | null;
  agentId: string | null;
}>(() => ({
  active: false,
  closing: false,
  switches: 0,
  entry: null,
  agentId: null,
}));

export function noteAssist(text: string): void {
  supportLog.add("info", "app", `Assistant: ${text}`);
}

export function flushAssistNotes(): void {
  for (const line of takeAssistNotes().split("\n")) {
    if (line.trim())
      supportLog.add(line.includes(" crash on ") ? "error" : "info", "app", `Assistant (native): ${line}`);
  }
}

export function startAssistSurface(): void {
  flushAssistNotes();
  noteAssist("panel started");
  useAssistOverlay.setState({ active: true, closing: false, entry: null, agentId: null });
  receiveAssistLaunch();
}

export function endAssistSurface(): void {
  noteAssist("panel closed");
  useComposerRequest.setState({ voice: null });
  useAssistOverlay.setState({ active: false, closing: false, entry: null, agentId: null });
}

export function noteAssistAgent(agentId: string | null): void {
  useAssistOverlay.setState({ agentId });
}

let switcher: ((agent: RecentAgent) => void) | null = null;

export function setAssistSwitcher(next: ((agent: RecentAgent) => void) | null): void {
  switcher = next;
}

export function switchAssistAgent(agent: RecentAgent): void {
  const { active, closing, agentId, entry, switches } = useAssistOverlay.getState();
  if (!active || closing || agent.agentId === agentId || !switcher) return;
  noteAssist(`switch to ${agent.name}`);
  useAssistOverlay.setState({ agentId: agent.agentId, entry: null, switches: switches + 1 });
  if (entry?.voice.open) entry.voice.leading.onPress();
  switcher(agent);
}

export function showAssistVoice(entry: AssistVoice): void {
  const { active, closing, agentId } = useAssistOverlay.getState();
  if (!active || closing) return;
  if (agentId !== null && entry.agentId !== agentId) return;
  if (!useAssistOverlay.getState().entry) noteAssist(`voice panel shown (${entry.voice.bar.title})`);
  useAssistOverlay.setState({ entry });
}

export function finishAssistOverlay(): void {
  const { active, closing } = useAssistOverlay.getState();
  if (!active || closing) return;
  noteAssist("finished");
  useAssistOverlay.setState({ closing: true });
  closeAssist();
}

export function openAssistInApp(): void {
  const { active, closing } = useAssistOverlay.getState();
  if (!active || closing) return;
  noteAssist("opened in the app");
  useAssistOverlay.setState({ active: false, entry: null });
  openAppFromAssist(null);
}
