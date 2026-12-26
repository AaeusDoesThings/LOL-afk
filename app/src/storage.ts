import * as SecureStore from 'expo-secure-store';

const KEY = 'pairing';

export type Pairing = { address: string; token: string };

export async function loadPairing(): Promise<Pairing | null> {
    try {
        const raw = await SecureStore.getItemAsync(KEY);
        return raw ? (JSON.parse(raw) as Pairing) : null;
    } catch {
        return null;
    }
}

export async function savePairing(p: Pairing): Promise<void> {
    await SecureStore.setItemAsync(KEY, JSON.stringify(p));
}

export async function clearPairing(): Promise<void> {
    await SecureStore.deleteItemAsync(KEY);
}