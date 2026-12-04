// Optional art for the agents: public/crew/avatars/<id>.png (portrait) and <id>-figure.png (standing figure in the office).
// A missing file is fine: the caller keeps drawing the built-in avatar. Each file is probed once per page load.
import { useEffect, useState } from 'react';

export type ArtKind = 'portrait' | 'figure';

/** The agent's id for art: the first name, lower case ("Arthur Hargreaves" gives "arthur"). */
export function artId(name: string): string {
  return (name.trim().split(/\s+/)[0] ?? '').toLowerCase().replace(/[^a-z0-9-]/g, '');
}
export function artUrl(name: string, kind: ArtKind): string | null {
  const id = artId(name);
  return id ? `/crew/avatars/${id}${kind === 'figure' ? '-figure' : ''}.png` : null;
}

const probed = new Map<string, Promise<boolean>>();
export function probeArt(url: string): Promise<boolean> {
  let p = probed.get(url);
  if (!p) {
    p = new Promise<boolean>((resolve) => {
      if (typeof Image === 'undefined') return resolve(false);
      const img = new Image();
      img.onload = () => resolve(true);
      img.onerror = () => resolve(false);
      img.src = url;
    });
    probed.set(url, p);
  }
  return p;
}

/** The art url once it is known to exist, otherwise null. */
export function useAgentArt(name: string | undefined, kind: ArtKind): string | null {
  const url = name ? artUrl(name, kind) : null;
  const [found, setFound] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setFound(null);
    if (url) void probeArt(url).then((ok) => { if (live && ok) setFound(url); });
    return () => { live = false; };
  }, [url]);
  return found;
}
