import { Menu, Moon, PanelLeftClose, PanelLeftOpen, Search, Sun, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { NAV } from "../lib/nav";
import { api } from "../lib/api";
import { useBusy, useDarkMode, useRequest, useStored } from "../lib/hooks";
import { CommandPalette } from "./CommandPalette";
import { cx } from "./ui";

const REPO = "https://github.com/itsmonir48/minilang-compiler";

function GithubIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.09 0 4.42-2.7 5.39-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />
    </svg>
  );
}

function Logo({ compact }: { compact: boolean }) {
  return (
    <div className={cx("flex items-center gap-2.5", compact ? "justify-center" : "px-2")}>
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-brand-700 font-mono text-sm font-bold text-white shadow-lg shadow-brand-900/40">{"{ }"}</div>
      <div className={cx("overflow-hidden whitespace-nowrap leading-tight transition-all duration-300", compact ? "w-0 opacity-0" : "w-40 opacity-100")}>
        <div className="text-[15px] font-bold text-white">MiniLang</div>
        <div className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-brand-300">Compiler Studio</div>
      </div>
    </div>
  );
}

function Sidebar({ compact, onNavigate }: { compact: boolean; onNavigate?: () => void }) {
  const info = useRequest(api.info, []);
  return (
    <nav className="flex h-full flex-col bg-navy-950 px-3 py-5">
      <Logo compact={compact} />
      <div className={cx("mt-7 flex-1 overflow-y-auto overflow-x-hidden transition-all duration-300", compact ? "space-y-3" : "space-y-5")}>
        {NAV.map((g) => (
          <div key={g.group}>
            <div className={cx("overflow-hidden whitespace-nowrap px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 transition-all duration-300",
              compact ? "h-0 opacity-0" : "h-6 opacity-100")}>{g.group}</div>
            <div className="space-y-0.5">
              {g.items.map((it) => (
                <NavLink key={it.path} to={it.path} end onClick={onNavigate} title={compact ? it.title : undefined}
                  className={({ isActive }) => cx(
                    "group relative flex items-center gap-3 rounded-lg py-2 text-sm font-medium transition-all duration-200",
                    compact ? "justify-center px-0" : "px-3",
                    isActive ? "bg-white/10 text-white shadow-inner"
                      : "text-slate-400 hover:bg-white/5 hover:text-slate-100")}>
                  {({ isActive }) => (<>
                    {isActive && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-brand-400" />}
                    <it.icon className={cx("h-[18px] w-[18px] shrink-0 transition-colors", isActive ? "text-brand-300" : "text-slate-500 group-hover:text-slate-300")} />
                    <span className={cx("overflow-hidden whitespace-nowrap transition-all duration-300", compact ? "w-0 opacity-0" : "opacity-100")}>{it.title}</span>
                  </>)}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className={cx("mt-4 overflow-hidden whitespace-nowrap border-t border-white/10 px-3 pt-4 text-[11px] leading-relaxed text-slate-500 transition-opacity duration-200",
        compact && "opacity-0")}>
        CIT 412 · Compiler Design and<br />Automata Theory Sessional
        {info.data && <div className="mt-1 font-mono text-[10.5px] text-slate-600">version {info.data.version}</div>}
      </div>
    </nav>
  );
}

/** Thin animated bar under the header while the server is computing. */
function ProgressBar() {
  const busy = useBusy();
  return (
    <div className={cx("pointer-events-none absolute inset-x-0 -bottom-px h-[2px] overflow-hidden transition-opacity duration-300",
      busy ? "opacity-100" : "opacity-0")}>
      <div className="animate-progress h-full w-1/3 rounded-full bg-gradient-to-r from-transparent via-brand-500 to-transparent" />
    </div>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const dark = useDarkMode();
  const [open, setOpen] = useState(false);
  const [compact, setCompact] = useStored("sidebar:compact", false);
  const [search, setSearch] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName);
      if ((e.key === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        setSearch(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const { pathname } = useLocation();
  const current = NAV.flatMap((g) => g.items.map((i) => ({ ...i, group: g.group })))
    .find((i) => i.path === pathname);
  const toggle = () => {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("theme", next ? "dark" : "light");
  };
  const iconBtn = "rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white";
  return (
    <div className="min-h-screen">
      <aside className={cx("fixed inset-y-0 left-0 z-30 hidden transition-[width] duration-300 ease-out lg:block",
        compact ? "w-[72px]" : "w-64")}>
        <Sidebar compact={compact} />
      </aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-slate-950/60 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 animate-slide-in shadow-2xl"><Sidebar compact={false} onNavigate={() => setOpen(false)} /></aside>
        </div>
      )}
      <div className={cx("transition-[padding] duration-300 ease-out", compact ? "lg:pl-[72px]" : "lg:pl-64")}>
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-slate-200/80 bg-white/80 px-4 backdrop-blur-md sm:px-6 dark:border-slate-800 dark:bg-slate-950/80">
          <button className={cx(iconBtn, "lg:hidden")} onClick={() => setOpen(true)} title="Menu">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <button className={cx(iconBtn, "hidden lg:block")} onClick={() => setCompact(!compact)}
            title={compact ? "Expand the sidebar" : "Collapse the sidebar"}>
            {compact ? <PanelLeftOpen className="h-[18px] w-[18px]" /> : <PanelLeftClose className="h-[18px] w-[18px]" />}
          </button>
          <div className="min-w-0 truncate text-sm">
            <span className="text-slate-400">{current?.group ?? "Overview"}</span>
            <span className="mx-2 text-slate-300 dark:text-slate-600">/</span>
            <span className="font-semibold text-slate-800 dark:text-slate-100">{current?.title ?? "Home"}</span>
          </div>
          <div className="ml-auto flex items-center gap-1">
            <button onClick={() => setSearch(true)} title="Search pages (Ctrl+K)"
              className="mr-2 hidden h-9 w-64 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-400 transition hover:border-slate-300 hover:text-slate-600 md:flex dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700 dark:hover:text-slate-300">
              <Search className="h-4 w-4" />
              <span className="flex-1 text-left">Search pages…</span>
              <kbd className="rounded border border-slate-200 bg-white px-1.5 font-sans text-[10.5px] font-semibold text-slate-400 dark:border-slate-700 dark:bg-slate-800">Ctrl K</kbd>
            </button>
            <button onClick={() => setSearch(true)} title="Search pages" className={cx(iconBtn, "md:hidden")}>
              <Search className="h-[18px] w-[18px]" />
            </button>
            <a href={REPO} target="_blank" rel="noreferrer" title="Source code on GitHub" className={iconBtn}>
              <GithubIcon className="h-[18px] w-[18px]" />
            </a>
            <button onClick={toggle} title={dark ? "Light mode" : "Dark mode"} className={iconBtn}>
              {dark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            </button>
          </div>
          <ProgressBar />
        </header>
        <CommandPalette open={search} onClose={() => setSearch(false)} />
        <main key={pathname} className="mx-auto max-w-[1680px] animate-page-in px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
