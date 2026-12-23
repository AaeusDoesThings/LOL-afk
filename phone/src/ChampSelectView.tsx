import { useEffect, useRef, useState, useMemo } from "react";
import {
  FlatList,
  Image,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import type { Champions } from "./ddragon";
import { styles } from "./ChampSelectView.styles";
import SpellPicker from "./SummonerSpells";
import RunePicker from "./Runes";

type Props = {
  champSelect: any;
  champs: Champions;
  statusText: string;
  onHover: (championId: number) => Promise<unknown>;
  onLock: () => Promise<unknown>;
  onSpells: (a: number, b: number) => Promise<unknown>;
  onRunes: () => Promise<any>;
  onRunePage: (pageId: number) => Promise<unknown>;
  onRuneSave: (page: any) => Promise<unknown>;
};

const ROLES: Record<string, string> = {
  top: "TOP",
  jungle: "JUNGLE",
  middle: "MID",
  bottom: "BOTTOM",
  utility: "SUPPORT",
};

// counts down between server updates
function useCountdown(timeLeftMs: number) {
  const [, tick] = useState(0);
  const endsAt = useMemo(() => Date.now() + timeLeftMs, [timeLeftMs]);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 100);
    return () => clearInterval(id);
  }, []);
  return Math.max(0, endsAt - Date.now());
}

function Timer({
  timeLeftMs,
  totalMs,
  infinite,
}: {
  timeLeftMs: number;
  totalMs: number;
  infinite: boolean;
}) {
  const msLeft = useCountdown(timeLeftMs);
  const fraction = infinite || !totalMs ? 1 : Math.min(1, msLeft / totalMs);
  return (
    <View style={styles.timerBox}>
      <Text style={styles.timer}>
        {infinite ? "∞" : Math.floor(msLeft / 1000)}
      </Text>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${fraction * 100}%` }]} />
      </View>
    </View>
  );
}

const clean = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

export default function ChampSelectView({
  champSelect,
  champs,
  statusText,
  onHover,
  onLock,
  onSpells,
  onRunes,
  onRunePage,
  onRuneSave,
}: Props) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<number | null>(null);

  const action = champSelect.action;
  const banning = action?.type === "ban";
  const list: number[] =
    (banning
      ? champSelect.bannableChampionIds
      : champSelect.pickableChampionIds) ?? [];
  const allowed = new Set(list.filter((id) => id > 0));
  const banned = new Set<number>([
    ...champSelect.bans.myTeam,
    ...champSelect.bans.theirTeam,
  ]);

  const allyChoice = new Set<number>(
    champSelect.myTeam
      .filter((p: any) => !p.isMe)
      .map((p: any) => p.championId || p.intentChampionId),
  );

  const canChoose = (id: number) =>
    !banned.has(id) &&
    (banning || !allyChoice.has(id)) &&
    (allowed.size === 0 || allowed.has(id));

  const phase = champSelect.timer.phase;
  const title =
    phase === "PLANNING"
      ? "DECLARE YOUR CHAMPION!"
      : phase === "FINALIZATION"
        ? "PREPARE YOUR LOADOUT!"
        : !action?.isMyTurn
          ? "WAITING..."
          : banning
            ? "BAN A CHAMPION!"
            : "CHOOSE YOUR CHAMPION!";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const chosen: number = action?.championId || selected || 0;
  const canLock =
    !!action?.isMyTurn &&
    phase !== "PLANNING" &&
    chosen > 0 &&
    canChoose(chosen) &&
    !busy;

  useEffect(() => {
    setSelected(null);
    setError("");
  }, [action?.id]);

  async function hover(id: number) {
    setSelected(id);
    setError("");
    try {
      await onHover(id);
    } catch (err: any) {
      setSelected(null);
      setError(err.message);
    }
  }

  async function lock() {
    setBusy(true);
    setError("");
    try {
      await onLock();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const shown = Object.values(champs)
    .filter((c) => clean(c.name).includes(clean(search)))
    .sort((a, b) => a.name.localeCompare(b.name));

  const bans = (ids: number[]) => (
    <View style={styles.bans}>
      {[0, 1, 2, 3, 4].map((i) => (
        <View key={i} style={styles.banSlot}>
          {champs[ids[i]] ? (
            <Image
              source={{ uri: champs[ids[i]].icon }}
              style={styles.banIcon}
            />
          ) : null}
        </View>
      ))}
    </View>
  );

  const me = champSelect.myTeam.find((p: any) => p.isMe);

  return (
    <View style={styles.screen}>
      <View style={styles.banRow}>
        <View>
          <Text style={styles.banLabel}>YOUR BANS</Text>
          {bans(champSelect.bans.myTeam)}
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={styles.banLabel}>ENEMY BANS</Text>
          {bans(champSelect.bans.theirTeam)}
        </View>
      </View>
      <Text style={styles.title}>{title}</Text>
      <Timer
        timeLeftMs={champSelect.timer.timeLeftMs}
        totalMs={champSelect.timer.totalMs}
        infinite={champSelect.timer.infinite}
      />
      {statusText !== "Live" && (
        <Text style={styles.warning}>{statusText}</Text>
      )}

      <View style={styles.body}>
        <View style={styles.team}>
          {champSelect.myTeam.map((p: any) => {
            const champ = champs[p.championId || p.intentChampionId];
            return (
              <View key={p.cellId} style={[styles.player, p.isMe && styles.me]}>
                <View style={styles.portrait}>
                  {champ ? (
                    <Image
                      source={{ uri: champ.icon }}
                      style={[styles.portraitImg, !p.locked && styles.hovering]}
                    />
                  ) : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.role}>
                    {ROLES[p.position] ?? (p.isMe ? "YOU" : "ALLY")}
                  </Text>
                  <Text style={styles.champName} numberOfLines={1}>
                    {champ?.name ?? "..."}
                  </Text>
                </View>
              </View>
            );
          })}
          {me ? (
            <SpellPicker
              spell1Id={me.spell1Id}
              spell2Id={me.spell2Id}
              onChange={onSpells}
            />
          ) : null}
          <RunePicker load={onRunes} choose={onRunePage} save={onRuneSave} />
        </View>
        <View style={styles.main}>
          <TextInput
            style={styles.search}
            value={search}
            onChangeText={setSearch}
            placeholder="Search champion"
            placeholderTextColor="#a09b8c"
            autoCorrect={false}
          />
          <FlatList
            key="grid3"
            data={shown}
            numColumns={3}
            keyExtractor={(c) => String(c.id)}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <Pressable
                style={styles.cell}
                disabled={!canChoose(item.id)}
                onPress={() => hover(item.id)}
              >
                <View style={!canChoose(item.id) && styles.dim}>
                  <Image
                    source={{ uri: item.icon }}
                    style={[styles.icon, chosen === item.id && styles.selected]}
                  />
                </View>
                <Text style={styles.name} numberOfLines={1}>
                  {item.name}
                </Text>
              </Pressable>
            )}
          />
          {error ? <Text style={styles.warning}>{error}</Text> : null}
          <Pressable
            style={[styles.lock, !canLock && styles.dim]}
            disabled={!canLock}
            onPress={lock}
          >
            <Text style={styles.lockText}>
              {busy
                ? "LOCKING..."
                : `${banning ? "BAN" : "LOCK IN"} ${champs[chosen]?.name ?? ""}`}
            </Text>
          </Pressable>
        </View>
        <View style={styles.enemies}>
          {champSelect.theirTeam.map((p: any) => {
            const champ = champs[p.championId];
            return (
              <View key={p.cellId} style={styles.enemy}>
                <View style={[styles.portrait, styles.enemyPortrait]}>
                  {champ ? (
                    <Image
                      source={{ uri: champ.icon }}
                      style={styles.portraitImg}
                    />
                  ) : null}
                </View>
                <Text style={styles.champName} numberOfLines={1}>
                  {champ?.name ?? "?"}
                </Text>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}
