import { useState } from "react";
import { Pressable, Text, View } from "react-native";

export const TABS = ["Champions", "Settings"] as const;
export type Tab = (typeof TABS)[number];

export default function SideMenu({
  tab,
  onSelect,
}: {
  tab: Tab;
  onSelect: (t: Tab) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={{ position: "absolute", top: 12, left: 10, padding: 8 }}
      >
        <Text style={{ color: "white", fontSize: 28 }}>☰</Text>
      </Pressable>
      {open ? (
        <View
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: 0,
            right: 0,
            flexDirection: "row",
          }}
        >
          <View
            style={{
              width: "65%",
              backgroundColor: "#010a13",
              borderRightWidth: 1,
              borderColor: "#c8aa6e",
              padding: 20,
              gap: 8,
            }}
          >
            {TABS.map((t) => (
              <Pressable
                key={t}
                onPress={() => {
                  onSelect(t);
                  setOpen(false);
                }}
                style={{ padding: 12 }}
              >
                <Text
                  style={{
                    color: t === tab ? "#0ac8b9" : "#f0e6d2",
                    fontSize: 18,
                  }}
                >
                  {t}
                </Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            onPress={() => setOpen(false)}
            style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.6)" }}
          />
        </View>
      ) : null}
    </>
  );
}
