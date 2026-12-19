import { Image, View, Button, ScrollView, Text } from 'react-native';
import { useRemote } from './useRemote';
import type { Pairing } from './storage';
import { recDots } from './recDots';
import { useChampions } from './ddragon';

const LABEL = {
    connecting: 'Connecting...',
    live: 'Live',
    reconnecting: 'Reconnecting...',
    'auth-failed': 'Pairing token no longer valid. Disconnect and pair again.',
} as const;

export default function RemoteScreen({ pairing, onDisconnect }: { pairing: Pairing; onDisconnect: () => void }) {
    const { state, status } = useRemote(pairing);
    const dots = recDots(status === 'reconnecting');
    const champs = useChampions();
    const ids: number[] = (state?.champSelect?.pickableChampionIds ?? []).filter((id: number) => id > 0);
    return (
        <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }}>
            <Text style={{ fontSize: 22, fontWeight: '600' }}>{status === 'reconnecting' ? `Reconnecting${dots}` : LABEL[status]}</Text>
            <Text>Phase: {state?.phase ?? '-'}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {ids.slice(0, 12).map((id) => (
                    <View key={id} style={{ alignItems: 'center', width: 64 }}>
                        {champs[id] ? <Image source={{ uri: champs[id].icon }} style={{ width: 56, height: 56, borderRadius: 8 }} onError={(e) => console.log('image error', champs[id].icon, e.nativeEvent.error)} onLoad={() => console.log('image ok')} /> : null}
                        <Text style={{ fontSize: 11 }} numberOfLines={1}>{champs[id]?.name ?? id}</Text>
                    </View>
                ))}
            </View>
            <Text selectable>{JSON.stringify(state, null, 2)}</Text>
            <Button title="Disconnect" onPress={onDisconnect} />
        </ScrollView>
    );
}