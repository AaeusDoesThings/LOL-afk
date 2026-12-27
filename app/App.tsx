import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import ConnectScreen from './src/ConnectScreen';
import { Pairing, clearPairing, loadPairing } from './src/storage';
import RemoteScreen from './src/RemoteScreen';

export default function App() {
  const [pairing, setPairing] = useState<Pairing | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    loadPairing().then((p) => { setPairing(p); setLoaded(true); });
  }, []);

  async function disconnect() {
    await clearPairing();
    setPairing(null);
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1 }}>
        {!loaded ? null : pairing ? (<RemoteScreen pairing={pairing} onDisconnect={disconnect} />) : (<ConnectScreen onConnected={setPairing} />)}
      </SafeAreaView>
      <StatusBar style="auto" />
    </SafeAreaProvider>
  );
}