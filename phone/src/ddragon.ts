import { useEffect, useState } from 'react';

export type Champion = { id: number; name: string; icon: string };
export type Champions = Record<number, Champion>;

const BASE = 'https://ddragon.leagueoflegends.com';

export async function loadChamps(): Promise<Champions> {
    const versions: string[] = await (await fetch(`${BASE}/api/versions.json`)).json();
    const version = versions[0];
    const res = await fetch(`${BASE}/cdn/${version}/data/en_US/champion.json`);
    const json = await res.json();

    const map: Champions = {};
    for (const c of Object.values<any>(json.data)) {
        const id = Number(c.key);
        map[id] = { id, name: c.name, icon: `${BASE}/cdn/${version}/img/champion/${c.image.full}` };
    }
    return map;
}

export function useChampions(): Champions {
    const [champs, setChamps] = useState<Champions>({});
    useEffect(() => {
        loadChamps().then(setChamps).catch(() => { });
    }, []);
    return champs;
}