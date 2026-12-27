import { View, Button, Text, Modal } from "react-native";
import { useRemote } from "./useRemote";
import type { Pairing } from "./storage";
import { recDots } from "./recDots";
import { useChampions } from "./ddragon";
import { useEffect, useMemo, useState } from "react";
import { ApiClient, ApiError, normalizeBaseUrl } from "./api";
import ReadyCheckCard from "./ReadyCheckCard";
import ChampSelectView from "./ChampSelectView";
import ChampionBrowser from "./ChampionBrowser";

const LABEL = {
  connecting: "Connecting...",
  live: "Live",
  reconnecting: "Reconnecting...",
  "auth-failed": "Pairing token no longer valid. Disconnect and pair again.",
} as const;

const PHASES: Record<string, string> = {
  None: "Waiting for a lobby",
  Lobby: "In Lobby",
  Matchmaking: "Searching for a match",
  ReadyCheck: "Match Found",
  GameStart: "Game Start",
  InProgress: "Get back on yo pc mate",
};

export default function RemoteScreen({
  pairing,
  onDisconnect,
}: {
  pairing: Pairing;
  onDisconnect: () => void;
}) {
  const { state, status } = useRemote(pairing);
  const dots = recDots(status === "reconnecting");
  const champs = useChampions();
  
  const api = useMemo(
    () => new ApiClient(normalizeBaseUrl(pairing.address), pairing.token),
    [pairing.token, pairing.address],
  );
  const [accepting, setAccepting] = useState(false);
  const [acceptingErr, setAcceptingErr] = useState("");

  useEffect(() => {
    if (!state?.readyCheck) setAcceptingErr("");
  }, [state?.readyCheck]);

  async function accept() {
    setAccepting(true);
    setAcceptingErr("");
    try {
      await api.accept();
    } catch (err) {
      setAcceptingErr(
        err instanceof ApiError
          ? err.message
          : `Could not reach the server: ${String(err)}`,
      );
    } finally {
      setAccepting(false);
    }
  }

  if (state?.phase === "ChampSelect" && state.champSelect) {
    return (
      <ChampSelectView
        champSelect={state.champSelect}
        champs={champs}
        statusText={LABEL[status]}
        onHover={(id) => api.hover(id)}
        onLock={() => api.lock()}
        onSpells={(a, b) => api.setSpells(a, b)}
        onRunes={() => api.runes()}
        onRunePage={(id) => api.setRunePage(id)}
        onRuneSave={(page) => api.saveRunePage(page)}
      />
    );
  }

  return (
    <View style={{ flex: 1, padding: 20, gap: 12, backgroundColor: "#0a1428" }}>
      <Text style={{ color: "#a09b8c", textAlign: "center" }}>
        {status === "reconnecting" ? `Reconnecting${dots}` : LABEL[status]}
      </Text>
      <Text style={{ color: "#f0e6d2", fontSize: 24, fontWeight: "800", textAlign: "center", fontFamily: "Georgia"}}>
        {PHASES[state?.phase ?? "None"] ?? state?.phase}
      </Text>

      <View style={{ flex: 1 }}>
        <ChampionBrowser champs={champs} />
      </View>

      <Modal
        visible={status === "live" && !!state?.readyCheck}
        transparent
        animationType="fade"
      >
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "rgba(0,0,0,0.85)" }}>
          {state?.readyCheck ? (
            <ReadyCheckCard
              readyCheck={state.readyCheck}
              onAccept={accept}
              busy={accepting}
              error={acceptingErr}
            />
          ) : null}
        </View>
      </Modal>
      <Button title="Disconnect" onPress={onDisconnect} />
    </View>
  );
}