import type { ReactNode } from "react";
import { create } from "zustand";
import type { ComposerVoice } from "@/features/chat/components/composer-voice";
import type { VoicePalette, voiceAccent } from "@/features/chat/model/voice-palette";
import { supportLog } from "@/features/support/model/support-log";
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

export async function startAssistOverlay(): Promise<void> {
  noteAssist("started");
  const translucent = await setAssistWindow(true);
  noteAssist(`see-through window ${translucent ? "on" : "refused"}`);
  if (translucent) useAssistOverlay.setState({ active: true, entry: null });
}

export function noteAssist(text: string): void {
  supportLog.add("info", "app", `Assistant: ${text}`);
}

export function showAssistVoice(entry: AssistVoice): void {
  if (!useAssistOverlay.getState().active) return;
  if (!useAssistOverlay.getState().entry) noteAssist(`voice panel shown (${entry.voice.bar.title})`);
  useAssistOverlay.setState({ entry });
}

export function finishAssistOverlay(): void {
  if (!useAssistOverlay.getState().active) return;
  noteAssist("finished");
  leaveAssist();
  useAssistOverlay.setState({ active: false, entry: null });
}

export function openAssistInApp(): void {
  if (!useAssistOverlay.getState().active) return;
  noteAssist("opened in the app");
  useAssistOverlay.setState({ active: false, entry: null });
  void setAssistWindow(false);
}
