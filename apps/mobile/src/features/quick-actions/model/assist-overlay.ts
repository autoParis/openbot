import type { ReactNode } from "react";
import { create } from "zustand";
import type { ComposerVoice } from "@/features/chat/components/composer-voice";
import { useComposerRequest } from "@/features/chat/model/composer-requests";
import type { VoicePalette, voiceAccent } from "@/features/chat/model/voice-palette";
import { supportLog } from "@/features/support/model/support-log";
import { closeAssist, openAppFromAssist, receiveAssistLaunch, takeAssistNotes } from "../quick-actions-native";

export interface AssistVoice {
  voice: ComposerVoice;
  avatar: ReactNode | undefined;
  palette: VoicePalette;
  accent: ReturnType<typeof voiceAccent>;
}

export const useAssistOverlay = create<{ active: boolean; entry: AssistVoice | null; agentId: string | null }>(() => ({
  active: false,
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
  useAssistOverlay.setState({ active: true, entry: null, agentId: null });
  receiveAssistLaunch();
}

export function endAssistSurface(): void {
  noteAssist("panel closed");
  useComposerRequest.setState({ voice: null });
  useAssistOverlay.setState({ active: false, entry: null, agentId: null });
}

export function noteAssistAgent(agentId: string | null): void {
  useAssistOverlay.setState({ agentId });
}

export function showAssistVoice(entry: AssistVoice): void {
  if (!useAssistOverlay.getState().active) return;
  if (!useAssistOverlay.getState().entry) noteAssist(`voice panel shown (${entry.voice.bar.title})`);
  useAssistOverlay.setState({ entry });
}

export function finishAssistOverlay(): void {
  if (!useAssistOverlay.getState().active) return;
  noteAssist("finished");
  useAssistOverlay.setState({ active: false, entry: null });
  closeAssist();
}

export function openAssistInApp(): void {
  if (!useAssistOverlay.getState().active) return;
  noteAssist("opened in the app");
  useAssistOverlay.setState({ active: false, entry: null });
  openAppFromAssist(null);
}
