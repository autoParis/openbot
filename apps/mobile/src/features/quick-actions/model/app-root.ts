import { useEffect, useState } from "react";

let owner: symbol | null = null;
const waiting = new Set<() => void>();

function claim(token: symbol): boolean {
  if (owner !== null && owner !== token) return false;
  owner = token;
  return true;
}

function release(token: symbol): void {
  if (owner !== token) return;
  owner = null;
  for (const retry of [...waiting]) retry();
}

export function useAppRoot(name: string, onClaim?: () => void, onRelease?: () => void): boolean {
  const [token] = useState(() => Symbol(name));
  const [owned, setOwned] = useState(false);
  useEffect(() => {
    if (owned) return;
    const retry = () => {
      if (!claim(token)) return;
      onClaim?.();
      setOwned(true);
    };
    waiting.add(retry);
    retry();
    return () => {
      waiting.delete(retry);
    };
  }, [owned, token, onClaim]);
  useEffect(() => {
    if (!owned) return;
    return () => {
      onRelease?.();
      release(token);
    };
  }, [owned, token, onRelease]);
  return owned;
}
