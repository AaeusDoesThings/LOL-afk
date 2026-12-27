import { useState } from "react";
import {
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  loadAbilities,
  type Ability,
  type Champion,
  type Champions,
} from "./ddragon";

const clean = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, "");

export default function ChampionBrowser({ champs }: { champs: Champions }) {
  const [search, setSearch] = useState("");
  const [champ, setChamp] = useState<Champion | null>(null);
  const [abilities, setAbilities] = useState<Ability[]>([]);
  const [error, setError] = useState("");

  const shown = Object.values(champs)
    .filter((c) => clean(c.name).includes(clean(search)))
    .sort((a, b) => a.name.localeCompare(b.name));

  async function open(c: Champion) {
    setChamp(c);
    setAbilities([]);
    setError("");
    try {
      setAbilities(await loadAbilities(c));
    } catch {
      setError("Could not load abilities.");
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <TextInput
        style={s.search}
        value={search}
        onChangeText={setSearch}
        placeholder="Search champion"
        placeholderTextColor="#a09b8c"
        autoCorrect={false}
      />
      <FlatList
        data={shown}
        numColumns={4}
        keyExtractor={(c) => String(c.id)}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <Pressable style={s.cell} onPress={() => open(item)}>
            <Image source={{ uri: item.icon }} style={s.icon} />
            <Text style={s.name} numberOfLines={1}>
              {item.name}
            </Text>
          </Pressable>
        )}
      />

      {champ ? (
        <View style={s.panel}>
          <Text style={s.title}>{champ.name}</Text>
          {error ? <Text style={s.text}>{error}</Text> : null}
          <ScrollView>
            {abilities.map((a) => (
              <View key={a.key} style={{ marginBottom: 14 }}>
                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
                >
                  <Image
                    source={{ uri: a.icon }}
                    style={{ width: 36, height: 36 }}
                  />
                  <Text style={s.spell}>
                    {a.key}: {a.name}
                  </Text>
                </View>
                {a.cooldown ? (
                  <Text style={s.stats}>
                    Cooldown {a.cooldown}s · Cost {a.cost} · Range {a.range}
                  </Text>
                ) : null}
                <Text style={s.text}>{a.description}</Text>
              </View>
            ))}
          </ScrollView>
          <Pressable onPress={() => setChamp(null)} style={{ padding: 10 }}>
            <Text style={[s.spell, { textAlign: "center" }]}>CLOSE</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  search: {
    color: "#f0e6d2",
    borderWidth: 1,
    borderColor: "#3c3320",
    borderRadius: 8,
    padding: 10,
    marginBottom: 8,
  },
  cell: { width: "25%", alignItems: "center", marginBottom: 8 },
  icon: { width: 60, height: 60, borderRadius: 8 },
  name: { color: "#f0e6d2", fontSize: 11 },
  panel: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#0a1428",
    borderWidth: 1,
    borderColor: "#c8aa6e",
    borderRadius: 12,
    padding: 12,
  },
  title: {
    color: "#f0e6d2",
    fontSize: 20,
    fontWeight: "800",
    textAlign: "center",
    marginBottom: 10,
  },
  spell: { color: "#c8aa6e", fontWeight: "700" },
  stats: { color: "#0ac8b9", fontSize: 12, marginTop: 4 },
  text: { color: "#f0e6d2", fontSize: 13, marginTop: 4 },
});
