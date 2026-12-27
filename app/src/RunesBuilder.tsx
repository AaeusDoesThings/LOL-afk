import { useState } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import type { Rune, RuneTree } from "./ddragon";

export type Page = {
  id: number;
  name: string;
  styleId: number;
  subStyleId: number;
  perkIds: number[];
  editable: boolean;
};
export type SavePage = {
  id?: number;
  name: string;
  primaryStyleId: number;
  subStyleId: number;
  perkIds: number[];
};

// stat shards aren't in Data Dragon
const SHARDS: [number, string][][] = [
  [
    [5008, "Adaptive"],
    [5005, "Atk Speed"],
    [5007, "Haste"],
  ],
  [
    [5008, "Adaptive"],
    [5010, "Move Speed"],
    [5001, "HP Scaling"],
  ],
  [
    [5011, "Health"],
    [5013, "Tenacity"],
    [5001, "HP Scaling"],
  ],
];

type Props = {
  trees: RuneTree[];
  page: Page | null; // null = new page
  onSave: (page: SavePage) => Promise<void>;
  onCancel: () => void;
};

export default function RuneBuilder({ trees, page, onSave, onCancel }: Props) {
  const [name, setName] = useState(page?.name ?? "Phone page");
  const [primary, setPrimary] = useState(page?.styleId ?? 0);
  const [sub, setSub] = useState(page?.subStyleId ?? 0);
  const [main, setMain] = useState<number[]>(page?.perkIds.slice(0, 4) ?? []);
  const [second, setSecond] = useState<{ row: number; id: number }[]>(() => {
    const tree = trees.find((t) => t.id === page?.subStyleId);
    return (page?.perkIds.slice(4, 6) ?? []).map((id) => ({
      id,
      row: tree?.slots.findIndex((s) => s.some((r) => r.id === id)) ?? -1,
    }));
  });
  const [shards, setShards] = useState<number[]>(
    page?.perkIds.slice(6, 9) ?? [],
  );
  const [busy, setBusy] = useState(false);

  const first = trees.find((t) => t.id === primary);
  const other = trees.find((t) => t.id === sub);
  const ready =
    !!name.trim() &&
    !!first &&
    !!other &&
    main.filter(Boolean).length === 4 &&
    second.length === 2 &&
    shards.filter(Boolean).length === 3;

  const icon = (r: Rune, on: boolean, press: () => void, size = 40) => (
    <Pressable key={r.id} onPress={press} style={{ opacity: on ? 1 : 0.3 }}>
      <Image source={{ uri: r.icon }} style={{ width: size, height: size }} />
    </Pressable>
  );
  const row = {
    flexDirection: "row",
    justifyContent: "space-around",
    marginVertical: 6,
  } as const;
  const label = { color: "#a09b8c", fontWeight: "700", marginTop: 8 } as const;

  async function save() {
    setBusy(true);
    await onSave({
      id: page?.id,
      name: name.trim(),
      primaryStyleId: primary,
      subStyleId: sub,
      perkIds: [...main, ...second.map((s) => s.id), ...shards],
    });
    setBusy(false);
  }

  return (
    <View style={{ flexShrink: 1 }}>
      <TextInput
        value={name}
        onChangeText={setName}
        style={{
          color: "#f0e6d2",
          borderWidth: 1,
          borderColor: "#3c3320",
          borderRadius: 6,
          padding: 8,
        }}
      />
      <ScrollView>
        <Text style={label}>PRIMARY</Text>
        <View style={row}>
          {trees.map((t) =>
            icon(
              t,
              t.id === primary,
              () => {
                if (t.id === primary) return;
                setPrimary(t.id);
                setMain([]);
                if (t.id === sub) {
                  setSub(0);
                  setSecond([]);
                }
              },
              32,
            ),
          )}
        </View>
        {first?.slots.map((runes, i) => (
          <View key={i} style={row}>
            {runes.map((r) =>
              icon(r, main[i] === r.id, () =>
                setMain((m) => {
                  const next = [0, 1, 2, 3].map((n) => m[n] ?? 0);
                  next[i] = r.id;
                  return next;
                }),
              ),
            )}
          </View>
        ))}

        <Text style={label}>SECONDARY</Text>
        <View style={row}>
          {trees
            .filter((t) => t.id !== primary)
            .map((t) =>
              icon(
                t,
                t.id === sub,
                () => {
                  if (t.id === sub) return;
                  setSub(t.id);
                  setSecond([]);
                },
                32,
              ),
            )}
        </View>
        {other?.slots.slice(1).map((runes, i) => (
          <View key={i} style={row}>
            {runes.map((r) =>
              icon(
                r,
                second.some((s) => s.id === r.id),
                () =>
                  setSecond((list) =>
                    [
                      ...list.filter((s) => s.row !== i + 1),
                      { row: i + 1, id: r.id },
                    ].slice(-2),
                  ),
              ),
            )}
          </View>
        ))}

        <Text style={label}>SHARDS</Text>
        {SHARDS.map((options, i) => (
          <View key={i} style={row}>
            {options.map(([id, text]) => (
              <Pressable
                key={id}
                onPress={() =>
                  setShards((s) => {
                    const next = [0, 1, 2].map((n) => s[n] ?? 0);
                    next[i] = id;
                    return next;
                  })
                }
              >
                <Text
                  style={{ color: shards[i] === id ? "#0ac8b9" : "#5b5a56" }}
                >
                  {text}
                </Text>
              </Pressable>
            ))}
          </View>
        ))}
      </ScrollView>

      <View style={row}>
        <Pressable onPress={onCancel}>
          <Text style={{ color: "#a09b8c", padding: 8 }}>CANCEL</Text>
        </Pressable>
        <Pressable
          onPress={save}
          disabled={!ready || busy}
          style={{ opacity: ready && !busy ? 1 : 0.4 }}
        >
          <Text style={{ color: "#0ac8b9", fontWeight: "800", padding: 8 }}>
            {busy ? "SAVING..." : "SAVE"}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
