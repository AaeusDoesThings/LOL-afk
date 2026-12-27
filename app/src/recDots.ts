import { useEffect, useState } from 'react';

export function recDots(active: boolean, max = 3, everyMs = 5000): string {
    const [dots, setDots] = useState(1);

    useEffect(() => {
        setDots(1);
        if (!active) return;
        const id = setInterval(() => setDots((d) => (d >= max ? 0 : d + 1)), everyMs);
        return () => clearInterval(id);
    }, [active]);

    return '.'.repeat(dots);
}