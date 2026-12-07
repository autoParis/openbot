import type { RemoteWorkspacePreferences } from "@openbot/team-client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { supportLog, supportLogValue } from "@/features/support/model/support-log";
import { useWorkspaceSelectorScope } from "@/features/workspace/context/workspace-store";
import type { MobileAgent, MobileServer } from "@/features/workspace/model/workspace-types";
import * as LockedKeychain from "@/shared/lib/locked-keychain";
import { useText } from "@/shared/lib/text";
import { loadAssistAgentChoice, useAssistAgentChoice } from "./model/assist-agent-choice";
import { flushAssistNotes } from "./model/assist-overlay";
import { loadQuickActionChoice, useQuickActionChoice } from "./model/quick-action-choice";
import { currentRecentAgents, quickActionItems, type RecentAgent, withOpenedAgent } from "./model/quick-action-items";
import { decodeRecentAgents, recentAgentsKey, useAssistAgent, useOpenedChat } from "./model/recent-agents";
import { publishQuickActions } from "./quick-actions-native";

const NO_IDS: readonly string[] = [];
const ASSIST_CHOICE_LIMIT = 5;

interface QuickActionsSyncProps {
  apiUrl: string;
  userId: string;
  servers: readonly MobileServer[];
  serversReady: boolean;
  activeServerId: string | null;
  agents: readonly MobileAgent[];
  preferences: Readonly<Record<string, RemoteWorkspacePreferences>>;
}

export function QuickActionsSync({
  apiUrl,
  userId,
  servers,
  serversReady,
  activeServerId,
  agents,
  preferences,
}: QuickActionsSyncProps): null {
  const { t } = useText();
  const key = recentAgentsKey(apiUrl, userId);
  const [recents, setRecents] = useState(() => readRecentAgents(key));
  const saved = useRef(recents === null ? null : JSON.stringify(recents));
  const openedAgentId = useOpenedChat((state) => state.agentId);
  const kinds = useQuickActionChoice((state) => state.kinds);
  const hiddenIds = useCallback((serverId: string) => preferences[serverId]?.hidden ?? NO_IDS, [preferences]);

  useEffect(() => {
    const opened = openedAgentId === null ? undefined : agents.find((agent) => agent.id === openedAgentId);
    if (!opened) return;
    useOpenedChat.setState({ agentId: null });
    if (hiddenIds(opened.serverId).includes(opened.id)) return;
    setRecents((current) => current && withOpenedAgent(current, opened));
  }, [openedAgentId, agents, hiddenIds]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") loadQuickActionChoice();
    });
    return () => subscription.remove();
  }, []);

  const current = useMemo(
    () => (recents && serversReady ? currentRecentAgents(recents, { servers, agents, hiddenIds }) : null),
    [recents, serversReady, servers, agents, hiddenIds],
  );

  useEffect(() => {
    if (!current) return;
    const value = JSON.stringify(current);
    if (value !== saved.current) {
      saved.current = value;
      LockedKeychain.setItemAsync(key, value).catch((error: unknown) => {
        supportLog.add("warn", "app", `Recent agents not saved: ${supportLogValue(error)}`);
      });
    }
    if (!kinds) loadQuickActionChoice();
    else void publishQuickActions(quickActionItems({ kinds, recents: current, servers, activeServerId, t }));
  }, [current, key, kinds, servers, activeServerId, t]);

  const pinned = useAssistAgentChoice((state) => state.target);
  const workspaceScope = useWorkspaceSelectorScope();

  useEffect(() => {
    flushAssistNotes();
  }, []);

  useEffect(() => {
    void loadAssistAgentChoice(apiUrl, userId);
  }, [apiUrl, userId]);

  useEffect(() => {
    if (!current) return;
    const pinnedAgent = pinned
      ? agents.find((agent) => agent.serverId === pinned.serverId && agent.id === pinned.agentId)
      : undefined;
    const agent = pinnedAgent
      ? { serverId: pinnedAgent.serverId, agentId: pinnedAgent.id, name: pinnedAgent.name }
      : (current[0] ?? firstVisibleAgent(agents, activeServerId, hiddenIds));
    const others = current.filter(
      (recent) => !agent || recent.serverId !== agent.serverId || recent.agentId !== agent.agentId,
    );
    const choices = (agent ? [agent, ...others] : others).slice(0, ASSIST_CHOICE_LIMIT).flatMap((recent) => {
      const found = agents.find((item) => item.serverId === recent.serverId && item.id === recent.agentId);
      return found ? [{ ...recent, seed: found.avatarSeed, hue: found.avatarHue, color: found.avatarColor }] : [];
    });
    useAssistAgent.setState({ agent, choices, scope: workspaceScope });
  }, [current, pinned, agents, activeServerId, hiddenIds, workspaceScope]);

  return null;
}

function readRecentAgents(key: string): RecentAgent[] | null {
  try {
    return decodeRecentAgents(LockedKeychain.getItem(key));
  } catch {
    return null;
  }
}

function firstVisibleAgent(
  agents: readonly MobileAgent[],
  activeServerId: string | null,
  hiddenIds: (serverId: string) => readonly string[],
): RecentAgent | null {
  const agent = agents.find((item) => item.serverId === activeServerId && !hiddenIds(item.serverId).includes(item.id));
  return agent ? { serverId: agent.serverId, agentId: agent.id, name: agent.name } : null;
}
