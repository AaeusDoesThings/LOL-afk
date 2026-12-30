import { useEffect, useState } from "react";

export type Champion = { id: number; name: string; icon: string };
export type Champions = Record<number, Champion>;

const BASE = "https://ddragon.leagueoflegends.com";

export async function loadChamps(): Promise<Champions> {
  const versions: string[] = await (
    await fetch(`${BASE}/api/versions.json`)
  ).json();
  const version = versions[0];
  const res = await fetch(`${BASE}/cdn/${version}/data/en_US/champion.json`);
  const json = await res.json();

  const map: Champions = {};
  for (const c of Object.values<any>(json.data)) {
    const id = Number(c.key);
    map[id] = {
      id,
      name: c.name,
      icon: `${BASE}/cdn/${version}/img/champion/${c.image.full}`,
    };
  }
  return map;
}

export function useChampions(): Champions {
  const [champs, setChamps] = useState<Champions>({});
  useEffect(() => {
    loadChamps()
      .then(setChamps)
      .catch(() => {});
  }, []);
  return champs;
}

export type Rune = { id: number; name: string; icon: string };
export type RuneTree = {
  id: number;
  name: string;
  icon: string;
  slots: Rune[][];
};

export async function loadRuneTrees(): Promise<RuneTree[]> {
  const versions: string[] = await (
    await fetch(`${BASE}/api/versions.json`)
  ).json();
  const res = await fetch(
    `${BASE}/cdn/${versions[0]}/data/en_US/runesReforged.json`,
  );
  const json: any[] = await res.json();

  const shape = (r: any): Rune => ({
    id: r.id,
    name: r.name,
    icon: `${BASE}/cdn/img/${r.icon}`,
  });
  return json.map((tree) => ({
    ...shape(tree),
    slots: tree.slots.map((slot: any) => slot.runes.map(shape)),
  }));
}

export function useRuneTrees(): RuneTree[] {
  const [trees, setTrees] = useState<RuneTree[]>([]);
  useEffect(() => {
    loadRuneTrees()
      .then(setTrees)
      .catch((err) => console.log("rune trees failed:", err.message));
  }, []);
  return trees;
}

export type Ability = {
  key: string;
  name: string;
  icon: string;
  description: string;
  cooldown?: string;
  cost?: string;
  range?: string;
};

const cache: Record<number, Ability[]> = {};

const plain = (s: string) =>
  s.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, "");

export async function loadAbilities(champ: Champion): Promise<Ability[]> {
  if (cache[champ.id]) return cache[champ.id];

  const [, version, file] = champ.icon.match(
    /cdn\/([^/]+)\/img\/champion\/(.+)\.png$/,
  )!;
  const res = await fetch(
    `${BASE}/cdn/${version}/data/en_US/champion/${file}.json`,
  );
  const data = (await res.json()).data[file];
  const img = `${BASE}/cdn/${version}/img`;

  return (cache[champ.id] = [
    {
      key: "P",
      name: data.passive.name,
      icon: `${img}/passive/${data.passive.image.full}`,
      description: plain(data.passive.description),
    },
    ...data.spells.map((s: any, i: number) => ({
      key: "QWER"[i],
      name: s.name,
      icon: `${img}/spell/${s.image.full}`,
      description: plain(s.description),
      cooldown: s.cooldownBurn,
      cost: s.costBurn,
      range: s.rangeBurn,
    })),
  ]);
}
