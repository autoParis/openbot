import { isDynamicRecord, isString } from "@openbot/contracts/runtime-values";
import * as SecureStore from "expo-secure-store";
import { create } from "zustand";
import { accountScope } from "@/shared/lib/account-scope";

export interface AssistAgentTarget {
  serverId: string;
  agentId: string;
}

export const useAssistAgentChoice = create<{
  account: string | null;
  target: AssistAgentTarget | null;
  saving: boolean;
}>(() => ({ account: null, target: null, saving: false }));

function accountKey(apiUrl: string, userId: string): string {
  return `openbot.assist-agent.v1.${accountScope(apiUrl, userId)}`;
}

export async function loadAssistAgentChoice(apiUrl: string, userId: string): Promise<void> {
  const account = accountKey(apiUrl, userId);
  if (useAssistAgentChoice.getState().account === account) return;
  let target: AssistAgentTarget | null = null;
  try {
    const value = JSON.parse((await SecureStore.getItemAsync(account)) ?? "null");
    if (isDynamicRecord(value) && isString(value.serverId) && isString(value.agentId))
      target = { serverId: value.serverId, agentId: value.agentId };
  } catch {}
  if (useAssistAgentChoice.getState().account !== account) useAssistAgentChoice.setState({ account, target });
}

export async function saveAssistAgentChoice(
  apiUrl: string,
  userId: string,
  target: AssistAgentTarget | null,
): Promise<void> {
  const account = accountKey(apiUrl, userId);
  useAssistAgentChoice.setState({ account, target, saving: true });
  try {
    if (target) await SecureStore.setItemAsync(account, JSON.stringify(target));
    else await SecureStore.deleteItemAsync(account);
  } finally {
    useAssistAgentChoice.setState({ saving: false });
  }
}
