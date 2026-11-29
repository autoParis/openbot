import type { ReactNode } from "react";
import { create } from "zustand";
import type { ComposerVoice } from "@/features/chat/components/composer-voice";
import type { VoicePalette, voiceAccent } from "@/features/chat/model/voice-palette";
import { leaveAssist, setAssistWindow } from "../quick-actions-native";

export interface AssistVoice {
  voice: ComposerVoice;
  avatar: ReactNode | undefined;
  palette: VoicePalette;
  accent: ReturnType<typeof voiceAccent>;
}

export const useAssistOverlay = create<{ active: boolean; entry: AssistVoice | null }>(() => ({
  active: false,
  entry: null,
}));

export function startAssistOverlay(): void {
  useAssistOverlay.setState({ active: true, entry: null });
}

export function showAssistVoice(entry: AssistVoice): void {
  if (useAssistOverlay.getState().active) useAssistOverlay.setState({ entry });
}

export function finishAssistOverlay(): void {
  if (!useAssistOverlay.getState().active) return;
  leaveAssist();
  useAssistOverlay.setState({ active: false, entry: null });
}

export function openAssistInApp(): void {
  if (!useAssistOverlay.getState().active) return;
  useAssistOverlay.setState({ active: false, entry: null });
  setAssistWindow(false);
}
