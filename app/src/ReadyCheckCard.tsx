import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { styles, SIZE, STROKE } from "./ReadyCardCheck.styles";

const READY_SECONDS = 10;
const R = (SIZE - STROKE) / 2;
const LENGTH = 2 * Math.PI * R;

export type ReadyCheck = {
  playerResponse: "None" | "Accepted" | "Declined";
  timer: number | null; // seconds elapsed, counts UP
  seenAt: number;
};

type Props = {
  readyCheck: ReadyCheck;
  onAccept: () => void;
  busy: boolean;
  error: string;
};

export default function ReadyCheckCard({
  readyCheck,
  onAccept,
  busy,
  error,
}: Props) {
  const [, tick] = useState(0);
  const [endsAt] = useState(
    () => Date.now() + (READY_SECONDS - (readyCheck.timer ?? 0)) * 1000,
  );

  useEffect(() => {
    let id: number;
    const loop = () => {
      tick((n) => n + 1);
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, []);

  const secondsLeft = Math.max(0, (endsAt - Date.now()) / 1000);
  const left = Math.ceil(secondsLeft);
  const fraction = Math.min(1, secondsLeft / READY_SECONDS);
  const disabled = busy || left === 0;

  return (
    <View style={styles.wrap}>
      <View style={styles.circle}>
        <Svg width={SIZE} height={SIZE} style={styles.ring}>
          <Circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={R}
            stroke="#3c3320"
            strokeWidth={STROKE}
            fill="none"
          />
          <Circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={R}
            stroke="#0ac8b9"
            strokeWidth={STROKE}
            fill="none"
            strokeDasharray={`${LENGTH} ${LENGTH}`}
            strokeDashoffset={LENGTH * (1 - fraction)}
            strokeLinecap="round"
            transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          />
        </Svg>
        <Text style={styles.title}>MATCH FOUND</Text>
        <Text style={styles.sub}>
          {readyCheck.playerResponse === "Accepted"
            ? "Waiting for the others..."
            : readyCheck.playerResponse === "Declined"
              ? "You declined"
              : `${left}s left`}
        </Text>
      </View>
      {readyCheck.playerResponse === "None" && (
        <Pressable
          onPress={onAccept}
          disabled={disabled}
          style={({ pressed }) => [
            styles.button,
            (pressed || disabled) && { opacity: 0.6 },
          ]}
        >
          <Text style={styles.buttonText}>
            {busy ? "ACCEPTING..." : "ACCEPT!"}
          </Text>
        </Pressable>
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}
