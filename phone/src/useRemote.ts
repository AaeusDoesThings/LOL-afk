import { useEffect, useState } from 'react';
import { StateConnection, Status } from './connection';
import type { Pairing } from './storage';

export function useRemote(pairing: Pairing) {
    const [state, setState] = useState<any>(null);
    const [status, setStatus] = useState<Status>('connecting');

    useEffect(() => {
        const conn = new StateConnection(pairing, setState, setStatus);
        conn.start();
        return () => conn.stop();
    }, [pairing.address, pairing.token]);

    return { state, status };
}