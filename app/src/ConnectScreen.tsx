import { useState } from 'react';
import { Button, Text, TextInput, Keyboard, ScrollView } from 'react-native';
import { ApiClient, ApiError, normalizeBaseUrl } from './api';
import { Pairing, savePairing } from './storage';

export default function ConnectScreen({ onConnected }: { onConnected: (p: Pairing) => void }) {
    const [address, setAddress] = useState('');
    const [token, setToken] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    async function connect() {
        Keyboard.dismiss();
        setBusy(true);
        setError('');
        const pairing = { address: address.trim(), token: token.trim() };
        try {
            await new ApiClient(normalizeBaseUrl(pairing.address), pairing.token).state();
            await savePairing(pairing);
            onConnected(pairing);
        } catch (err) {
            setError(err instanceof ApiError ? `Server said ${err.status}: ${err.message}`
                : `Could not reach the server: ${String(err)}`);
        } finally {
            setBusy(false);
        }
    }

    return (
        <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }} keyboardShouldPersistTaps='handled'>
            <Text style={{ fontSize: 22, fontWeight: '600' }}>Connect to your PC</Text>
            <TextInput value={address} onChangeText={setAddress} placeholder="100.x.x.x:8787"
                autoCapitalize="none" autoCorrect={false} style={{ borderWidth: 1, padding: 10 }} />
            <TextInput value={token} onChangeText={setToken} placeholder="pairing token"
                autoCapitalize="none" autoCorrect={false} secureTextEntry
                style={{ borderWidth: 1, padding: 10 }} />
            <Button title={busy ? 'Connecting...' : 'Connect'} onPress={connect} disabled={busy || !address || !token} />
            {error ? <Text style={{ color: 'crimson' }}>{error}</Text> : null}
        </ScrollView>
    );
}