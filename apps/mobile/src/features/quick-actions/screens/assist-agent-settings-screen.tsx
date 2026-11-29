import { Typography } from "heroui-native";
import Check from "lucide-react-native/icons/check";
import { useEffect, useState } from "react";
import { useCSSVariable } from "uniwind";
import { BloubAvatarThumbnail } from "@/features/agents/components/bloub-avatar";
import { useMobileSession } from "@/features/auth/context/mobile-session-context";
import { SettingsContent, SettingsRow, SettingsSection } from "@/features/settings/components/settings-content";
import { useMobileWorkspaceSelector } from "@/features/workspace/context/mobile-workspace-context";
import { haptics } from "@/shared/lib/haptics";
import { useText } from "@/shared/lib/text";
import {
  type AssistAgentTarget,
  loadAssistAgentChoice,
  saveAssistAgentChoice,
  useAssistAgentChoice,
} from "../model/assist-agent-choice";

export function AssistAgentSettingsScreen() {
  const { t } = useText();
  const { session } = useMobileSession();
  const servers = useMobileWorkspaceSelector((current) => current.servers);
  const agents = useMobileWorkspaceSelector((current) => current.agents);
  const target = useAssistAgentChoice((state) => state.target);
  const ready = useAssistAgentChoice((state) => state.account !== null);
  const saving = useAssistAgentChoice((state) => state.saving);
  const accent = String(useCSSVariable("--openbot-accent"));
  const [error, setError] = useState<string | null>(null);
  const apiUrl = session?.apiUrl;
  const userId = session?.user.id;

  useEffect(() => {
    if (apiUrl && userId) void loadAssistAgentChoice(apiUrl, userId);
  }, [apiUrl, userId]);

  const choose = (next: AssistAgentTarget | null) => {
    if (!apiUrl || !userId) return;
    if (next?.serverId === target?.serverId && next?.agentId === target?.agentId) return;
    setError(null);
    void haptics.selection();
    void saveAssistAgentChoice(apiUrl, userId, next).catch(() => {
      setError(t("mobile.settings.saveFailed"));
      void haptics.notification("error");
    });
  };
  const mark = <Check size={18} color={accent} strokeWidth={2} />;
  const groups = servers
    .map((server) => ({ server, agents: agents.filter((agent) => agent.serverId === server.id) }))
    .filter((group) => group.agents.length > 0);
  const footer = error ?? t("mobile.settings.assistAgent.footer");

  return (
    <SettingsContent>
      <SettingsSection title={t("mobile.settings.shortcuts.agent")} footer={groups.length === 0 ? footer : undefined}>
        <SettingsRow
          checked={target === null}
          disclosure={false}
          disabled={!ready || saving}
          trailing={target === null ? mark : null}
          onPress={() => choose(null)}
        >
          <Typography.Paragraph>{t("mobile.settings.quickActions.latestChat")}</Typography.Paragraph>
        </SettingsRow>
      </SettingsSection>
      {groups.map((group, index) => (
        <SettingsSection
          key={group.server.id}
          title={group.server.name}
          footer={index === groups.length - 1 ? footer : undefined}
        >
          {group.agents.map((agent) => {
            const chosen = target?.serverId === agent.serverId && target.agentId === agent.id;
            return (
              <SettingsRow
                key={agent.id}
                checked={chosen}
                disclosure={false}
                disabled={!ready || saving}
                leading={
                  <BloubAvatarThumbnail
                    agentId={agent.id}
                    serverId={agent.serverId}
                    hue={agent.avatarHue}
                    color={agent.avatarColor}
                    seed={agent.avatarSeed}
                    size={32}
                  />
                }
                trailing={chosen ? mark : null}
                onPress={() => choose({ serverId: agent.serverId, agentId: agent.id })}
              >
                <Typography.Paragraph>{agent.name}</Typography.Paragraph>
              </SettingsRow>
            );
          })}
        </SettingsSection>
      ))}
    </SettingsContent>
  );
}
