import { ChevronDown } from "lucide-react";
import { api } from "../lib/api";
import { useRequest } from "../lib/hooks";
import { CodeEditor } from "./CodeEditor";
import { Label, inputClass } from "./ui";

/** Grammar picker (textbook grammars, as a compact dropdown) + a free editor; the text is
 * always editable, and editing it makes it "your own grammar". */
export function GrammarInput({ name, text, onPick, onChange }: {
  name: string | null; text: string; onPick: (name: string, text: string) => void;
  onChange: (text: string) => void;
}) {
  const files = useRequest(api.grammars, []);
  const current = files.data?.find((f) => f.name === name);
  return (
    <div className="space-y-3">
      <div>
        <Label>Grammar</Label>
        <div className="relative">
          <select className={`${inputClass} appearance-none pr-9 font-mono`} value={name ?? ""}
            onChange={(e) => {
              const f = files.data?.find((g) => g.name === e.target.value);
              if (f) onPick(f.name, f.text);
            }}>
            {name === null && <option value="">your own grammar (edited)</option>}
            {files.data?.map((f) => <option key={f.name} value={f.name}>{f.name}</option>)}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        </div>
        <p className="mt-1.5 min-h-5 text-xs leading-relaxed text-slate-500">
          {current?.description ?? (name === null ? "Your own grammar: pick a textbook grammar above to start again." : "")}
        </p>
      </div>
      <div>
        <Label hint={<>use <code>-&gt;</code>, <code>|</code> and <code>ε</code> (or <code>eps</code>)</>}>Rules</Label>
        <CodeEditor mode="grammar" value={text} onChange={onChange} height="170px" />
      </div>
    </div>
  );
}
