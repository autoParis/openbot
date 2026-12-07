import type { AvatarColor, AvatarHue } from "@openbot/contracts/ipc";
import { isDynamicRecord, isString } from "@openbot/contracts/runtime-values";
import type { ReactNode } from "react";
import { create } from "zustand";
import { accountScope } from "@/shared/lib/account-scope";
import { useAssistOverlay } from "./assist-overlay";
import type { RecentAgent } from "./quick-action-items";

export function recentAgentsKey(apiUrl: string, userId: string): string {
  return `openbot.recent-agents.v1.${accountScope(apiUrl, userId)}`;
}

export function decodeRecentAgents(stored: string | null): RecentAgent[] {
  if (!stored) return [];
  try {
    const value = JSON.parse(stored);
    if (!Array.isArray(value)) return [];
    return value.flatMap((item: unknown) =>
      isDynamicRecord(item) && isString(item.serverId) && isString(item.agentId) && isString(item.name)
        ? [{ serverId: item.serverId, agentId: item.agentId, name: item.name }]
        : [],
    );
  } catch {
    return [];
  }
}

export const useOpenedChat = create<{ agentId: string | null }>(() => ({ agentId: null }));

export function noteChatOpened(agentId: string): void {
  if (useAssistOverlay.getState().active) return;
  useOpenedChat.setState({ agentId });
}

export interface AssistChoice extends RecentAgent {
  seed: string;
  hue: AvatarHue | null;
  color: AvatarColor | null;
}

export const useAssistAgent = create<{
  agent: RecentAgent | null;
  choices: AssistChoice[];
  scope: ((node: ReactNode) => ReactNode) | null;
}>(() => ({
  agent: null,
  choices: [],
  scope: null,
}));

export function waitForAssistAgent(timeoutMs: number): Promise<RecentAgent | null> {
  const known = useAssistAgent.getState().agent;
  if (known) return Promise.resolve(known);
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      unsubscribe();
      resolve(null);
    }, timeoutMs);
    const unsubscribe = useAssistAgent.subscribe(({ agent }) => {
      if (!agent) return;
      clearTimeout(timer);
      unsubscribe();
      resolve(agent);
    });
  });
}
