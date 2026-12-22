import { useEffect, useRef, useState } from 'react';
import { Button, Text, View } from 'react-native';

const READY_SECONDS = 12;

export type ReadyCheck = {
    playerResponse: 'None' | 'Accepted' | 'Declined';
    timer: number | null;
    seenAt: number;
};

type Props = { readyCheck: ReadyCheck; onAccept: () => void; busy: boolean; error: string };

export default function ReadyCheckCard({ readyCheck, onAccept, busy, error }: Props) {
    const [, tick] = useState(0);
    const receivedAt = useRef(Date.now());

    useEffect(() => { receivedAt.current = Date.now(); }, [readyCheck.timer]);
    useEffect(() => {
        const id = setInterval(() => tick((n) => n + 1), 250);
        return () => clearInterval(id);
    }, []);

    const elapsed = (readyCheck.timer ?? 0) + (Date.now() - receivedAt.current) / 1000;
    const left = Math.max(0, Math.ceil(READY_SECONDS - elapsed));

    return (
        <View style={{ padding: 16, borderWidth: 2, borderRadius: 12, gap: 8 }}>
            <Text style={{ fontSize: 22, fontWeight: '700' }}>Match found!</Text>
            <Text>Time left: {left}s</Text>
            {readyCheck.playerResponse === 'None' && (
                <Button title={busy ? 'Accepting...' : 'Accept'} onPress={onAccept} disabled={busy || left === 0} />
            )}
            {readyCheck.playerResponse === 'Accepted' && <Text>Accepted. Waiting for the others...</Text>}
            {readyCheck.playerResponse === 'Declined' && <Text>You declined the match.</Text>}
            {error ? <Text style={{ color: 'crimson' }}>{error}</Text> : null}
        </View>
    );
}