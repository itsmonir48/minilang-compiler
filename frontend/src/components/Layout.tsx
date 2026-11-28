import { Menu, Moon, Sun, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { NAV } from "../lib/nav";
import { useDarkMode } from "../lib/hooks";
import { cx } from "./ui";

const REPO = "https://github.com/itsmonir48/minilang-compiler";

function GithubIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.09 0 4.42-2.7 5.39-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />
    </svg>
  );
}

function Logo() {
  return (
    <div className="flex items-center gap-2.5 px-2">
      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-brand-700 font-mono text-sm font-bold text-white shadow-lg shadow-brand-900/40">{"{ }"}</div>
      <div className="leading-tight">
        <div className="text-[15px] font-bold text-white">MiniLang</div>
        <div className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-brand-300">Compiler Studio</div>
      </div>
    </div>
  );
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="flex h-full flex-col bg-navy-950 px-3 py-5">
      <Logo />
      <div className="mt-7 flex-1 space-y-6 overflow-y-auto">
        {NAV.map((g) => (
          <div key={g.group}>
            <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{g.group}</div>
            <div className="space-y-0.5">
              {g.items.map((it) => (
                <NavLink key={it.path} to={it.path} end onClick={onNavigate}
                  className={({ isActive }) => cx(
                    "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    isActive ? "bg-white/10 text-white shadow-inner"
                      : "text-slate-400 hover:bg-white/5 hover:text-slate-100")}>
                  {({ isActive }) => (<>
                    <it.icon className={cx("h-4 w-4", isActive ? "text-brand-300" : "text-slate-500 group-hover:text-slate-300")} />
                    {it.title}
                    {isActive && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-brand-400" />}
                  </>)}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 border-t border-white/10 px-3 pt-4 text-[11px] leading-relaxed text-slate-500">
        CIT 412 · Compiler Design and<br />Automata Theory Sessional
      </div>
    </nav>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const dark = useDarkMode();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const current = NAV.flatMap((g) => g.items.map((i) => ({ ...i, group: g.group })))
    .find((i) => i.path === pathname);
  const toggle = () => {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("theme", next ? "dark" : "light");
  };
  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block"><Sidebar /></aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 shadow-2xl"><Sidebar onNavigate={() => setOpen(false)} /></aside>
        </div>
      )}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/80 px-4 backdrop-blur-md sm:px-6 dark:border-slate-800 dark:bg-slate-950/80">
          <button className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden dark:hover:bg-slate-800" onClick={() => setOpen(true)}>
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <div className="min-w-0 truncate text-sm">
            <span className="text-slate-400">{current?.group ?? "Overview"}</span>
            <span className="mx-2 text-slate-300 dark:text-slate-600">/</span>
            <span className="font-semibold text-slate-800 dark:text-slate-100">{current?.title ?? "Home"}</span>
          </div>
          <div className="ml-auto flex items-center gap-1">
            <a href={REPO} target="_blank" rel="noreferrer" title="Source code on GitHub"
              className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white">
              <GithubIcon className="h-[18px] w-[18px]" />
            </a>
            <button onClick={toggle} title={dark ? "Light mode" : "Dark mode"}
              className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white">
              {dark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            </button>
          </div>
        </header>
        <main key={pathname} className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 lg:px-10 animate-fade-in">{children}</main>
      </div>
    </div>
  );
}
