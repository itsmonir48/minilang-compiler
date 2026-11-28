import { CheckCircle2, XCircle } from "lucide-react";
import { useState } from "react";
import { Alert, Card, Code, Label, Loading, PageHeader, Panel, Presets, Table, Tabs, TextInput, inputClass } from "../components/ui";
import { api } from "../lib/api";
import { useDebounced, useRequest, useStored } from "../lib/hooks";

const SAMPLES: Record<string, string> = {
  vowels: "facetious\nabstemious\neducation\naeiou",
  ascending: "abc\nalmost\nba",
  comment: "/* ok */\n/* a */ b */\n/***/",
  no_repeat_digit: "1234\n1231",
  one_repeat_digit: "1121\n1122",
  no_abb: "abab\nabba\nbbaa",
  no_abb_subseq: "baab\nabab\nbbba",
  chess: "p-k4\nkbp*qn\np-k9",
  sql_select: "select\nSeLeCt\nselects",
};

function Items({ items }: { items: string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((x, i) => (
        <span key={i} className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[13px] text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
          {x === "" ? "ε" : x}
        </span>
      ))}
    </div>
  );
}

function StringTerms() {
  const [s, setS] = useStored("strings:s", "banana");
  const ds = useDebounced(s, 200);
  const { data } = useRequest(() => api.strings(ds), [ds]);
  return (
    <div className="space-y-5">
      <Card>
        <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
          <TextInput label="String s" hint="up to 16 characters" value={s} onChange={setS} maxLength={16} placeholder="type any string" />
          <Presets items={["banana", "abc", "abcd", "aab"].map((v) => ({ label: v, value: v }))} onPick={setS} />
        </div>
      </Card>
      {!data ? <Loading /> : (
        <div className="grid gap-5 [&>*]:min-w-0 xl:grid-cols-[1.4fr_1fr]">
          <Card title="String terms" subtitle="ε is the empty string">
            <div className="space-y-4">
              {([["Prefixes", data.prefixes], ["Suffixes", data.suffixes], ["Proper prefixes", data.proper_prefixes],
                ["Proper suffixes", data.proper_suffixes], ["Substrings", data.substrings]] as [string, string[]][]).map(([k, v]) => (
                <div key={k}><Label hint={`${v.length}`}>{k}</Label><Items items={v} /></div>
              ))}
              {data.subsequences
                ? <div><Label hint={`${data.subsequences.length}`}>Subsequences</Label><Items items={data.subsequences} /></div>
                : <p className="text-sm text-slate-500">Subsequences are listed only for strings of up to 12 characters.</p>}
            </div>
          </Card>
          <div className="space-y-4">
            <Card title="Counts" subtitle={`compared with the formula for n = ${ds.length} distinct characters`}>
              <Table head={["Kind", "Count for s", "Formula"]}
                rows={data.counts.map((c) => [c.kind.replaceAll("_", " "), <b>{c.actual}</b>, c.formula])} />
            </Card>
            {data.repeated && <Alert tone="info">s has repeated characters, so some substrings and subsequences coincide and the counts are below the formula.</Alert>}
          </div>
        </div>
      )}
    </div>
  );
}

function RegularDefinitions() {
  const defs = useRequest(api.regexDefs, []);
  const [name, setName] = useStored("regex:name", "no_abb");
  const [texts, setTexts] = useStored<Record<string, string>>("regex:texts", {});
  const text = texts[name] ?? SAMPLES[name] ?? "";
  const lines = useDebounced(text, 200).split("\n").filter((l) => l !== "");
  const res = useRequest(() => api.regex(name, lines), [name, lines.join("\n")]);
  const d = defs.data?.find((x) => x.name === name);
  if (!defs.data) return <Loading />;
  return (
    <div className="grid gap-5 [&>*]:min-w-0 xl:grid-cols-[1fr_1fr]">
      <Card title="Regular definition">
        <div className="space-y-4">
          <label className="block">
            <Label>Language</Label>
            <select className={inputClass} value={name} onChange={(e) => setName(e.target.value)}>
              {defs.data.map((x) => <option key={x.name} value={x.name}>{x.description}</option>)}
            </select>
          </label>
          {d && (d.pattern ? <Code>{d.pattern}</Code> : <p className="text-sm italic text-slate-500">Checked by a function, not a written-out expression.</p>)}
          {d?.note && <p className="text-sm text-slate-500">{d.note}</p>}
          <label className="block">
            <Label hint="one per line">Strings to test</Label>
            <textarea className={`${inputClass} h-40 font-mono`} value={text} spellCheck={false}
              onChange={(e) => setTexts({ ...texts, [name]: e.target.value })} />
          </label>
        </div>
      </Card>
      <Card title="Results">
        {res.data ? (
          <div className="space-y-1.5">
            {res.data.results.map((r, i) => (
              <div key={i} className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 dark:border-slate-800">
                <code className="font-mono text-sm">{r.string}</code>
                {r.match
                  ? <span className="flex items-center gap-1.5 text-sm font-medium text-emerald-600 dark:text-emerald-400"><CheckCircle2 className="h-4 w-4" />matches</span>
                  : <span className="flex items-center gap-1.5 text-sm font-medium text-slate-400"><XCircle className="h-4 w-4" />no match</span>}
              </div>
            ))}
            {res.data.results.length === 0 && <p className="text-sm text-slate-400">Type some strings on the left.</p>}
          </div>
        ) : <Loading />}
      </Card>
    </div>
  );
}

export default function StringsRegex() {
  const [tab, setTab] = useState<"terms" | "regex">("terms");
  return (
    <>
      <PageHeader eyebrow="Lexical analysis" title="Strings and Regular Definitions"
        description="Prefixes, suffixes, substrings and subsequences of a string, and the regular definitions of the lab sheet."
        chips={["3.3.1 Strings and languages", "3.3.4 Regular definitions"]} />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: "terms", label: "String terms" }, { id: "regex", label: "Regular definitions" }]} />
      <Panel id={tab}>{tab === "terms" ? <StringTerms /> : <RegularDefinitions />}</Panel>
    </>
  );
}
