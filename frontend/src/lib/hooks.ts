import { useEffect, useRef, useState } from "react";

/** `value`, but only after it has stopped changing for `ms` milliseconds. */
export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

/** Run an async request whenever `deps` change; old answers are ignored. */
export function useRequest<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<string | null>(null);
  const seq = useRef(0);
  useEffect(() => {
    const my = ++seq.current;
    setLoading(true);
    fn().then(
      (d) => { if (my === seq.current) { setData(d); setFailure(null); setLoading(false); } },
      (e: Error) => { if (my === seq.current) { setFailure(e.message); setLoading(false); } },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { data, loading, failure };
}

/** State kept in localStorage, so inputs survive a page reload. */
export function useStored<T>(key: string, initial: T) {
  const [v, setV] = useState<T>(() => {
    const raw = localStorage.getItem(`mls:${key}`);
    return raw === null ? initial : (JSON.parse(raw) as T);
  });
  useEffect(() => { localStorage.setItem(`mls:${key}`, JSON.stringify(v)); }, [key, v]);
  return [v, setV] as const;
}

/** True while the <html> element has the "dark" class. */
export function useDarkMode() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  useEffect(() => {
    const obs = new MutationObserver(() =>
      setDark(document.documentElement.classList.contains("dark")));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);
  return dark;
}
