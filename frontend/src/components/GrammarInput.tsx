import { api } from "../lib/api";
import { useRequest } from "../lib/hooks";
import { CodeEditor } from "./CodeEditor";
import { Label, cx } from "./ui";

/** Grammar picker (textbook grammars) + a free editor; the text is always editable. */
export function GrammarInput({ name, text, onPick, onChange }: {
  name: string | null; text: string; onPick: (name: string, text: string) => void;
  onChange: (text: string) => void;
}) {
  const files = useRequest(api.grammars, []);
  const current = files.data?.find((f) => f.name === name);
  return (
    <div className="space-y-3">
      <div>
        <Label>Textbook grammars</Label>
        <div className="flex flex-wrap gap-1.5">
          {files.data?.map((f) => (
            <button key={f.name} title={f.description} onClick={() => onPick(f.name, f.text)}
              className={cx("rounded-md border px-2 py-0.5 font-mono text-xs transition",
                f.name === name
                  ? "border-brand-500 bg-brand-600 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-brand-900/40")}>
              {f.name}
            </button>
          ))}
        </div>
        <p className="mt-2 min-h-5 text-xs text-slate-500">{current?.description ?? (name === null ? "Your own grammar." : "")}</p>
      </div>
      <div>
        <Label hint={<>use <code>-&gt;</code>, <code>|</code> and <code>ε</code> (or <code>eps</code>)</>}>Grammar</Label>
        <CodeEditor mode="grammar" value={text} onChange={onChange} height="180px" />
      </div>
    </div>
  );
}
