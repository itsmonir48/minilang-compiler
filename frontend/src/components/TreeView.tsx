import { hierarchy, tree as d3tree } from "d3-hierarchy";
import { Maximize2, Minus, Plus } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { TreeNode } from "../lib/api";
import { cx } from "./ui";

/** A layout item. Leaves above the bottom row get invisible placeholders down to it
 * (`placeholder`), so the tidy layout keeps room for them on every level. */
interface Item { node: TreeNode; key: string; depth: number; placeholder: boolean }

const CHAR_W = 7.4;
const LINE_H = 13;

function label(n: TreeNode) {
  return n.lexeme !== null && n.lexeme !== n.symbol ? `${n.symbol} (${n.lexeme})` : n.symbol;
}

function attrLines(n: TreeNode, show: boolean) {
  return show ? Object.entries(n.attrs).map(([k, v]) => `${k} = ${v}`) : [];
}

/**
 * A parse tree drawn as SVG (d3-hierarchy layout).
 * - activePath: child indexes of the node to highlight (orange)
 * - pending leaves (nonterminals not expanded yet) are dashed
 * - alignLeaves: put every leaf on the bottom row, like textbook parse trees
 */
export function TreeView({ root, activePath, showAttrs = true, alignLeaves = true, minHeight = 220, hideRoot = false }: {
  root: TreeNode; activePath?: number[] | null; showAttrs?: boolean; alignLeaves?: boolean;
  minHeight?: number;
  /** draw only the root's subtrees side by side (a forest, e.g. the stack of an LR parser) */
  hideRoot?: boolean;
}) {
  const layout = useMemo(() => {
    const maxDepth = (t: TreeNode): number => 1 + Math.max(-1, ...t.children.map(maxDepth));
    const bottom = alignLeaves ? maxDepth(root) : 0;
    const kids = (d: Item): Item[] => {
      if (d.node.children.length && !d.placeholder)
        return d.node.children.map((c, i) => ({ node: c, key: `${d.key}.${i}`, depth: d.depth + 1, placeholder: false }));
      // a leaf (or its placeholder) above the bottom row continues one level down
      if (alignLeaves && d.depth < bottom)
        return [{ node: d.node, key: `${d.key}~`, depth: d.depth + 1, placeholder: false }];
      return [];
    };
    const h = hierarchy<Item>({ node: root, key: "r", depth: 0, placeholder: false }, kids);
    // everything that has a placeholder child is itself only a placeholder
    h.each((n) => { if (n.children && !n.data.node.children.length) n.data.placeholder = true; });
    const width = (d: { data: Item }) => {
      const lines = [label(d.data.node), ...attrLines(d.data.node, showAttrs)];
      return Math.max(...lines.map((l) => l.length * CHAR_W)) + 18;
    };
    const maxAttrs = Math.max(0, ...h.descendants().map((d) => attrLines(d.data.node, showAttrs).length));
    const boxH = 24 + maxAttrs * LINE_H;
    const dy = boxH + 30;
    const p = d3tree<Item>().nodeSize([1, dy]).separation((a, b) => (width(a) + width(b)) / 2 + 12)(h);
    const all = p.descendants();
    const nodes = all.filter((n) => !n.data.placeholder && !(hideRoot && n.depth === 0));
    // draw each edge from a real node to its nearest real ancestor (skipping placeholders)
    // `joint`: the first node below the source; below it the edge drops straight down the
    // column that the placeholders reserved, so it never crosses another node
    const links = nodes.filter((n) => n.parent).map((n) => {
      let joint = n;
      while (joint.parent!.data.placeholder && joint.parent!.parent) joint = joint.parent!;
      return { source: joint.parent!, target: n, joint };
    }).filter((l) => !(hideRoot && l.source.depth === 0));     // no edges to a hidden root
    const minX = Math.min(...nodes.map((n) => n.x - width(n) / 2));
    const maxX = Math.max(...nodes.map((n) => n.x + width(n) / 2));
    const top = nodes.length ? Math.min(...nodes.map((n) => n.y)) : 0;
    for (const n of all) n.y -= top;                       // no empty row for a hidden root
    const height = (nodes.length ? Math.max(...nodes.map((n) => n.y)) : 0) + boxH;
    return { nodes, links, minX, maxX, height, width, boxH };
  }, [root, showAttrs, alignLeaves, hideRoot]);

  const activeKey = activePath ? ["r", ...activePath].join(".") : null;
  const pad = 16;
  const svgW = layout.maxX - layout.minX + 2 * pad;
  const svgH = layout.height + 2 * pad;

  // zoom: fit to the container width by default; +/- buttons and drag to pan
  const box = useRef<HTMLDivElement>(null);
  const [cw, setCw] = useState(800);
  const [zoom, setZoom] = useState<number | null>(null);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setCw(el.clientWidth));
    ro.observe(el);
    setCw(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const fit = Math.min(1.15, cw / svgW);
  const scale = zoom ?? fit;
  useEffect(() => { setPan({ x: 0, y: 0 }); }, [root]);
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);

  return (
    <div className="relative">
      <div className="absolute right-2 top-2 z-10 flex gap-1 rounded-lg border border-slate-200 bg-white/90 p-0.5 shadow-sm backdrop-blur dark:border-slate-700 dark:bg-slate-900/90">
        <ZoomBtn onClick={() => setZoom(Math.min(scale * 1.25, 3))} title="Zoom in"><Plus className="h-3.5 w-3.5" /></ZoomBtn>
        <ZoomBtn onClick={() => setZoom(Math.max(scale / 1.25, 0.2))} title="Zoom out"><Minus className="h-3.5 w-3.5" /></ZoomBtn>
        <ZoomBtn onClick={() => { setZoom(null); setPan({ x: 0, y: 0 }); }} title="Fit"><Maximize2 className="h-3.5 w-3.5" /></ZoomBtn>
      </div>
      <div ref={box} className="cursor-grab overflow-hidden active:cursor-grabbing"
        style={{ height: Math.max(minHeight, svgH * scale + 8) }}
        onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y }; (e.target as Element).setPointerCapture?.(e.pointerId); }}
        onPointerMove={(e) => { const d = drag.current; if (d) setPan({ x: d.px + e.clientX - d.x, y: d.py + e.clientY - d.y }); }}
        onPointerUp={() => { drag.current = null; }}>
        <svg width={svgW * scale} height={svgH * scale} viewBox={`0 0 ${svgW} ${svgH}`}
          style={{ transform: `translate(${pan.x + Math.max(0, (cw - svgW * scale) / 2)}px, ${pan.y}px)` }}
          className="select-none font-sans">
          <g transform={`translate(${pad - layout.minX}, ${pad})`}>
            {layout.links.map((l) => {
              const sy = l.source.y + layout.boxH - 6;
              const jointY = l.joint.y;                  // read at draw time (after any shift)
              const my = (sy + jointY) / 2;
              return (
                <path key={l.target.data.key}
                  d={`M${l.source.x},${sy} C${l.source.x},${my} ${l.target.x},${my} ${l.target.x},${jointY + 2} L${l.target.x},${l.target.y + 2}`}
                  className="fill-none stroke-slate-300 transition-all duration-300 dark:stroke-slate-600" strokeWidth={1.3} />
              );
            })}
            {layout.nodes.map((n) => {
              const nd = n.data.node;
              const leaf = !nd.children.length;
              const w = layout.width(n);
              const attrs = attrLines(nd, showAttrs);
              const active = n.data.key.replace(/~+$/, "") === activeKey;
              const terminal = leaf && !nd.pending;
              const h = 22 + attrs.length * LINE_H;
              return (
                <g key={n.data.key} transform={`translate(${n.x}, ${n.y})`} className="transition-transform duration-300 ease-out">
                  <rect x={-w / 2} y={0} width={w} height={h} rx={6}
                    className={cx("transition-colors duration-200",
                      active ? "fill-amber-100 stroke-amber-500 dark:fill-amber-900/60"
                        : nd.pending ? "fill-transparent stroke-slate-300 dark:stroke-slate-600"
                          : terminal ? "fill-brand-50 stroke-brand-200 dark:fill-brand-900/50 dark:stroke-brand-800"
                            : "fill-white stroke-slate-300 dark:fill-slate-800 dark:stroke-slate-600")}
                    strokeWidth={active ? 2 : 1} strokeDasharray={nd.pending ? "4 3" : undefined} />
                  <text x={0} y={15} textAnchor="middle"
                    className={cx("text-[12px] font-semibold",
                      nd.pending ? "fill-slate-400" : terminal ? "fill-brand-700 dark:fill-brand-300" : "fill-slate-800 dark:fill-slate-100")}>
                    {label(nd)}
                  </text>
                  {attrs.map((a, i) => (
                    <text key={a} x={0} y={15 + (i + 1) * LINE_H} textAnchor="middle"
                      className="fill-slate-500 text-[10.5px] dark:fill-slate-400">{a}</text>
                  ))}
                </g>
              );
            })}
          </g>
        </svg>
      </div>
    </div>
  );
}

function ZoomBtn({ children, onClick, title }: { children: ReactNode; onClick: () => void; title: string }) {
  return (
    <button title={title} onClick={onClick}
      className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-200">
      {children}
    </button>
  );
}
