import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

const KEY = "pairing";
const web = Platform.OS === "web";

export type Pairing = { address: string; token: string };

export async function loadPairing(): Promise<Pairing | null> {
  try {
    if (web) {
      const token = new URLSearchParams(location.hash.slice(1)).get("token");
      if (token) {
        const p = { address: location.host, token };
        await savePairing(p);
        return p;
      }
    }
    const raw = web
      ? localStorage.getItem(KEY)
      : await SecureStore.getItemAsync(KEY);
    return raw ? (JSON.parse(raw) as Pairing) : null;
  } catch {
    return null;
  }
}

export async function savePairing(p: Pairing): Promise<void> {
  if (web) localStorage.setItem(KEY, JSON.stringify(p));
  else await SecureStore.setItemAsync(KEY, JSON.stringify(p));
}

export async function clearPairing(): Promise<void> {
  if (web) {
    history.replaceState(null, "", location.pathname);
    localStorage.removeItem(KEY);
  } else {
    await SecureStore.deleteItemAsync(KEY);
  }
}
