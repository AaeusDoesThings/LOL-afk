import { useEffect, useState } from "react";
import { Image, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { useRuneTrees } from "./ddragon";
import RuneBuilder, { type Page, type SavePage } from "./RunesBuilder";

type Runes = { currentId: number | null; pages: Page[] };
type Props = {
  load: () => Promise<Runes>;
  choose: (pageId: number) => Promise<unknown>;
  save: (page: SavePage) => Promise<unknown>;
};

export default function RunePicker({ load, choose, save }: Props) {
  const trees = useRuneTrees();
  const [runes, setRunes] = useState<Runes>({ currentId: null, pages: [] });
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  // undefined = show the list, null = new page, Page = editing it
  const [editing, setEditing] = useState<Page | null | undefined>(undefined);

  async function refresh() {
    try {
      setRunes(await load());
      setError("");
    } catch (err: any) {
      setError(err.message);
    }
  }
  useEffect(() => {
    refresh();
  }, []);

  async function pick(id: number) {
    try {
      await choose(id);
      setRunes((r) => ({ ...r, currentId: id }));
      setOpen(false);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function savePage(page: SavePage) {
    try {
      await save(page);
      await refresh();
      setEditing(undefined);
    } catch (err: any) {
      setError(err.message);
    }
  }

  const iconFor = (styleId: number) =>
    trees.find((t) => t.id === styleId)?.icon;
  const current = runes.pages.find((p) => p.id === runes.currentId);

  return (
    <View>
      <Text style={{ color: "#a09b8c", fontSize: 10, fontWeight: "700" }}>
        RUNES
      </Text>
      <Pressable
        onPress={() => {
          setOpen(true);
          setEditing(undefined);
          refresh();
        }}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
          marginTop: 4,
          padding: 6,
          borderWidth: 1,
          borderColor: "#c8aa6e",
          borderRadius: 6,
        }}
      >
        {current && iconFor(current.styleId) ? (
          <Image
            source={{ uri: iconFor(current.styleId) }}
            style={{ width: 24, height: 24 }}
          />
        ) : null}
        <Text
          style={{ color: "#f0e6d2", fontSize: 11, flex: 1 }}
          numberOfLines={2}
        >
          {current?.name ?? "Choose"}
        </Text>
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            padding: 20,
            backgroundColor: "rgba(0,0,0,0.8)",
          }}
        >
          <View
            style={{
              maxHeight: "85%",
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
                marginBottom: 8,
              }}
            >
              Rune pages
            </Text>

            {editing !== undefined ? (
              <RuneBuilder
                trees={trees}
                page={editing}
                onSave={savePage}
                onCancel={() => setEditing(undefined)}
              />
            ) : (
              <>
                <ScrollView style={{ flexShrink: 1 }}>
                  {runes.pages.map((p) => (
                    <View
                      key={p.id}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        marginBottom: 6,
                      }}
                    >
                      <Pressable
                        onPress={() => pick(p.id)}
                        style={{
                          flex: 1,
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 10,
                          padding: 10,
                          borderWidth: 1,
                          borderRadius: 8,
                          borderColor:
                            p.id === runes.currentId ? "#0ac8b9" : "#3c3320",
                        }}
                      >
                        {iconFor(p.styleId) ? (
                          <Image
                            source={{ uri: iconFor(p.styleId) }}
                            style={{ width: 32, height: 32 }}
                          />
                        ) : null}
                        <Text style={{ color: "#f0e6d2", flex: 1 }}>
                          {p.name}
                        </Text>
                      </Pressable>
                      {p.editable ? (
                        <Pressable
                          onPress={() => setEditing(p)}
                          style={{ padding: 10 }}
                        >
                          <Text style={{ color: "#c8aa6e" }}>EDIT</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ))}
                </ScrollView>
                <Pressable
                  onPress={() => setEditing(null)}
                  style={{ padding: 10 }}
                >
                  <Text
                    style={{
                      color: "#0ac8b9",
                      textAlign: "center",
                      fontWeight: "800",
                    }}
                  >
                    + NEW PAGE
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setOpen(false)}
                  style={{ padding: 6 }}
                >
                  <Text style={{ color: "#a09b8c", textAlign: "center" }}>
                    CLOSE
                  </Text>
                </Pressable>
              </>
            )}

            {error ? (
              <Text style={{ color: "#ff6b6b", textAlign: "center" }}>
                {error}
              </Text>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}
