import { Image, View, Button, ScrollView, Text, Modal } from "react-native";
import { useRemote } from "./useRemote";
import type { Pairing } from "./storage";
import { recDots } from "./recDots";
import { useChampions } from "./ddragon";
import { useEffect, useMemo, useState } from "react";
import { ApiClient, ApiError, normalizeBaseUrl } from "./api";
import ReadyCheckCard from "./ReadyCheckCard";
import ChampSelectView from "./ChampSelectView";

const LABEL = {
  connecting: "Connecting...",
  live: "Live",
  reconnecting: "Reconnecting...",
  "auth-failed": "Pairing token no longer valid. Disconnect and pair again.",
} as const;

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
  const ids: number[] = (state?.champSelect?.pickableChampionIds ?? []).filter(
    (id: number) => id > 0,
  );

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
    <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }}>
      <Text style={{ fontSize: 22, fontWeight: "600" }}>
        {status === "reconnecting" ? `Reconnecting${dots}` : LABEL[status]}
      </Text>
      <Text>Phase: {state?.phase ?? "-"}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {ids.slice(0, 12).map((id) => (
          <View key={id} style={{ alignItems: "center", width: 64 }}>
            {champs[id] ? (
              <Image
                source={{ uri: champs[id].icon }}
                style={{ width: 56, height: 56, borderRadius: 8 }}
                onError={(e) =>
                  console.log(
                    "image error",
                    champs[id].icon,
                    e.nativeEvent.error,
                  )
                }
                onLoad={() => console.log("image ok")}
              />
            ) : null}
            <Text style={{ fontSize: 11 }} numberOfLines={1}>
              {champs[id]?.name ?? id}
            </Text>
          </View>
        ))}
      </View>
      <Text selectable>{JSON.stringify(state, null, 2)}</Text>
      <Modal
        visible={status === "live" && !!state?.readyCheck}
        transparent
        animationType="fade"
      >
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            alignItems: "center",
            backgroundColor: "rgba(0,0,0,0.85)",
          }}
        >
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
    </ScrollView>
  );
}
