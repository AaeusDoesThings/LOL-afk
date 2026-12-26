import { useEffect, useState } from "react";
import { Image, Modal, Pressable, Text, View } from "react-native";

type Spell = { id: number; name: string; icon: string };
const BASE = "https://ddragon.leagueoflegends.com";

function useSpells() {
  const [spells, setSpells] = useState<Spell[]>([]);
  useEffect(() => {
    (async () => {
      const [version] = await (await fetch(`${BASE}/api/versions.json`)).json();
      const json = await (
        await fetch(`${BASE}/cdn/${version}/data/en_US/summoner.json`)
      ).json();
      setSpells(
        Object.values<any>(json.data)
          .filter((s) => s.modes.includes("CLASSIC"))
          .map((s) => ({
            id: Number(s.key),
            name: s.name,
            icon: `${BASE}/cdn/${version}/img/spell/${s.image.full}`,
          })),
      );
    })().catch(() => {});
  }, []);
  return spells;
}

type Props = {
  spell1Id: number;
  spell2Id: number;
  onChange: (a: number, b: number) => Promise<unknown>;
};

export default function SpellPicker({ spell1Id, spell2Id, onChange }: Props) {
  const spells = useSpells();
  const [slot, setSlot] = useState<0 | 1 | null>(null); // which slot the popup is changing
  const [error, setError] = useState("");
  const current = [spell1Id, spell2Id];

  async function choose(id: number) {
    if (slot === null) return;
    const next = [...current];
    if (next[1 - slot] === id) next[1 - slot] = next[slot]; // picking the other one swaps them
    next[slot] = id;
    setError("");
    try {
      await onChange(next[0], next[1]);
      setSlot(null);
    } catch (err: any) {
      setError(err.message);
    }
  }
  return (
    <View>
      <Text style={{ color: "#a09b8c", fontSize: 10, fontWeight: "700" }}>
        SPELLS
      </Text>
      <View style={{ flexDirection: "row", gap: 6, marginTop: 4 }}>
        {([0, 1] as const).map((i) => {
          const s = spells.find((x) => x.id === current[i]);
          return (
            <Pressable
              key={i}
              onPress={() => {
                setError("");
                setSlot(i);
              }}
              style={{
                width: 44,
                height: 44,
                borderWidth: 1,
                borderColor: "#c8aa6e",
                borderRadius: 6,
                overflow: "hidden",
              }}
            >
              {s ? (
                <Image
                  source={{ uri: s.icon }}
                  style={{ width: 42, height: 42 }}
                />
              ) : null}
            </Pressable>
          );
        })}
      </View>

      <Modal
        visible={slot !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSlot(null)}
      >
        <Pressable
          onPress={() => setSlot(null)}
          style={{
            flex: 1,
            justifyContent: "center",
            padding: 20,
            backgroundColor: "rgba(0,0,0,0.8)",
          }}
        >
          <View
            onStartShouldSetResponder={() => true}
            style={{
              backgroundColor: "#0a1428",
              borderWidth: 1,
              borderColor: "#c8aa6e",
              borderRadius: 12,
              padding: 12,
            }}
          >
            <Text
              style={{
                color: "#f0e6d2",
                fontSize: 18,
                fontWeight: "800",
                textAlign: "center",
              }}
            >
              Summoner spells
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
              {spells.map((s) => (
                <Pressable
                  key={s.id}
                  onPress={() => choose(s.id)}
                  style={{
                    width: "25%",
                    alignItems: "center",
                    paddingVertical: 8,
                  }}
                >
                  <Image
                    source={{ uri: s.icon }}
                    style={{ width: 52, height: 52, borderRadius: 6 }}
                  />
                  <Text style={{ color: "#f0e6d2", fontSize: 11 }}>
                    {s.name}
                  </Text>
                </Pressable>
              ))}
            </View>
            {error ? (
              <Text style={{ color: "#ff6b6b", textAlign: "center" }}>
                {error}
              </Text>
            ) : null}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}
