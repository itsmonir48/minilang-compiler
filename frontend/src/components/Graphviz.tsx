import type { Viz } from "@viz-js/viz";
import { useEffect, useRef, useState } from "react";

let vizPromise: Promise<Viz> | null = null;
// loaded on first use, so pages without diagrams do not download Graphviz
const getViz = () => (vizPromise ??= import("@viz-js/viz").then((m) => m.instance()));

/** Render a Graphviz DOT string to SVG in the browser (viz.js, no system Graphviz). */
export function Graphviz({ dot, className }: { dot: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    getViz().then((viz) => {
      if (!live || !ref.current) return;
      try {
        const svg = viz.renderSVGElement(dot);
        ref.current.replaceChildren(svg);
        setFailed(null);
      } catch (e) {
        setFailed(String(e));
      }
    });
    return () => { live = false; };
  }, [dot]);
  return (
    <>
      <div ref={ref} className={`viz flex justify-center ${className ?? ""}`} />
      {failed && <div className="text-xs text-red-500">{failed}</div>}
    </>
  );
}
