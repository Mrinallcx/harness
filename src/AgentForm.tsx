// Add or edit an agent and its sub-agents. Saved through the backend as agents/<id>.json.
import { useState, type FormEvent, type ReactNode } from "react";
import type { Agent, Source, SubAgent } from "./agents";

const field = "w-full rounded-sm border border-border bg-background px-2.5 py-2 text-[14px] text-foreground outline-none focus:border-ring";
const Label = ({ name, children }: { name: string; children: ReactNode }) => <label className="grid gap-1 text-[12px] text-muted-foreground">{name}{children}</label>;
const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "").replace(/^\d+/, "").replace(/agent$/, "").slice(0, 21);

type Draft = { id?: string; name: string; description: string; instructions: string; type: Source["type"]; url: string; key: string; method: string; path: string; items: string; old?: Source };

const draft = (part?: SubAgent): Draft => {
  const s = part?.source;
  return {
    id: part?.id, name: part?.name ?? "", description: part?.description ?? "", instructions: part?.instructions ?? "",
    type: s?.type ?? "none", url: s?.url ?? "", key: /\$\{(\w+)\}/.exec(JSON.stringify(s?.headers ?? {}))?.[1] ?? "",
    method: s?.method ?? "GET", path: s?.items_path ?? "", items: s?.items?.map((i) => [i.title, i.price, i.detail].filter((v) => v !== undefined).join(" | ")).join("\n") ?? "", old: s,
  };
};

function source(d: Draft): Source {
  // Anything the form does not show (other headers, renamed fields, allowed tools) is kept.
  const keep = d.old?.type === d.type ? d.old : undefined;
  const headers = d.key.trim() ? (keep && draft({ id: "", name: "", description: "", source: keep }).key === d.key.trim() ? keep.headers : { Authorization: `Bearer \${${d.key.trim()}}` }) : undefined;
  if (d.type === "demo") return { type: "demo", items: d.items.split("\n").filter((l) => l.trim()).map((line, i) => { const [title, price, detail] = line.split("|").map((p) => p.trim()); return { id: String(i + 1), title, price: Number(price) || 0, detail }; }) };
  if (d.type === "http") return { ...keep, type: "http", url: d.url.trim(), method: d.method, headers, items_path: d.path.trim() || undefined };
  if (d.type === "mcp") return { ...keep, type: "mcp", url: d.url.trim() || undefined, headers };
  return { type: "none" };
}

function Fields({ d, set, builtin }: { d: Draft; set: (change: Partial<Draft>) => void; builtin?: boolean }) {
  const on = (key: "name" | "description" | "instructions" | "url" | "key" | "method" | "path" | "items") => ({ value: d[key], onChange: (e: { target: { value: string } }) => set({ [key]: e.target.value }) });
  return (
    <>
      {!builtin && (
        <>
          <Label name="Name"><input required className={field} placeholder="Travel agent" {...on("name")} /></Label>
          <Label name="When to use it"><input required className={field} placeholder="Plan trips and check visa rules" {...on("description")} /></Label>
        </>
      )}
      <Label name="Instructions: how it should work"><textarea rows={3} className={field} placeholder={"Ask for the dates first. Prefer the cheapest option."} {...on("instructions")} /></Label>
      {!builtin && (
        <Label name="Data comes from">
          <select className={field} value={d.type} onChange={(e) => set({ type: e.target.value as Source["type"] })}>
            <option value="none">Instructions only</option>
            <option value="http">My API</option>
            <option value="mcp">An MCP server</option>
            <option value="demo">Demo items</option>
          </select>
        </Label>
      )}
      {d.type === "demo" && <Label name="Items, one per line: title | price | detail"><textarea required rows={3} className={field} {...on("items")} /></Label>}
      {(d.type === "http" || d.type === "mcp") && (
        <>
          <Label name={d.type === "mcp" ? "MCP server URL" : "API URL ({query} becomes the question)"}>
            <input required={!(d.type === "mcp" && d.old && !d.old.url)} className={field} placeholder={d.type === "mcp" ? "https://example.com/mcp" : "https://api.example.com/search?q={query}"} {...on("url")} />
          </Label>
          <Label name="Key name in .env, if it needs one (not the key itself)"><input className={field} placeholder="MY_API_KEY" pattern="[A-Z][A-Z0-9_]*" {...on("key")} /></Label>
          {d.type === "http" && (
            <details className="text-[12px] text-muted-foreground">
              <summary className="cursor-pointer">More API options</summary>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                <Label name="Method"><select className={field} {...on("method")}><option value="GET">GET (only reads)</option><option value="POST">POST (asks you first)</option></select></Label>
                <Label name="Where the list is in the answer"><input className={field} placeholder="data.results" {...on("path")} /></Label>
              </div>
            </details>
          )}
        </>
      )}
    </>
  );
}

export function AgentForm({ agent, limit: current, onSave, onClose }: { agent?: Agent; limit: number; onSave: (manifest: Record<string, unknown>) => Promise<void>; onClose: () => void }) {
  const builtin = !!agent && !agent.custom;
  const [main, setMain] = useState(() => draft(agent?.manifest));
  const [subs, setSubs] = useState(() => (agent?.manifest?.agents ?? []).map(draft));
  const [limit, setLimit] = useState(String(current));
  const [delivery, setDelivery] = useState(!!agent?.manifest?.delivery);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const id = agent?.id ?? slug(main.name);
  const change = (index: number) => (value: Partial<Draft>) => setSubs((list) => list.map((s, i) => (i === index ? { ...s, ...value } : s)));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const part = (d: Draft, key: string) => ({ id: key, name: d.name.trim(), description: d.description.trim(), instructions: d.instructions.trim() || undefined, source: source(d) });
    setSaving(true);
    setError("");
    try {
      const own = builtin ? { name: agent.name, description: `The ${agent.name}`, instructions: main.instructions.trim() || undefined, source: { type: "none" } } : part(main, id);
      await onSave({
        ...agent?.manifest, ...own, id, replace: !!agent, limit: Number(limit) || 0, delivery: builtin ? undefined : delivery,
        examples: agent?.manifest?.examples ?? [],
        agents: subs.map((s) => part(s, s.id ?? slug(s.name))),
      });
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-5 grid gap-3 rounded-[14px] border border-border bg-card p-4">
      {builtin && <p className="m-0 text-[14px] font-medium">{agent.name}</p>}
      <Fields d={main} set={(value) => setMain((d) => ({ ...d, ...value }))} builtin={builtin} />
      {!builtin && (
        <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={delivery} onChange={(e) => setDelivery(e.target.checked)} />Sells goods that need a delivery address</label>
      )}
      {!builtin && <Label name="Spending limit ($)"><input type="number" min={0} className={field} value={limit} onChange={(e) => setLimit(e.target.value)} /></Label>}

      {subs.map((sub, index) => (
        <fieldset key={index} className="m-0 grid gap-3 rounded-[10px] border border-border p-3">
          <legend className="px-1 text-[12px] text-muted-foreground">Sub-agent {index + 1}</legend>
          <Fields d={sub} set={change(index)} />
          <button type="button" className="justify-self-start text-[12px] text-muted-foreground underline" onClick={() => setSubs((list) => list.filter((_, i) => i !== index))}>Remove sub-agent</button>
        </fieldset>
      ))}
      {subs.length < 5 && <button type="button" className="h-8 justify-self-start rounded-full border border-dashed border-border px-4 text-[13px]" onClick={() => setSubs((list) => [...list, draft()])}>+ Add sub-agent</button>}

      {error && <p role="alert" className="m-0 text-[13px]" style={{ color: "var(--down)" }}>{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="h-8 rounded-full border border-border px-4 text-[13px]" onClick={onClose}>Cancel</button>
        <button type="submit" disabled={saving || !id} className="h-8 rounded-full bg-primary px-4 text-[13px] text-primary-foreground disabled:opacity-50">{saving ? "Saving…" : agent ? "Save" : "Add agent"}</button>
      </div>
    </form>
  );
}
