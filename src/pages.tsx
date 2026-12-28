import { useState } from "react";
import { AGENTS, type Agent, type AgentId } from "./agents";
import { AddressCard } from "./Address";
import { AgentForm } from "./AgentForm";
import type { Wallet } from "./api";
import type { Data } from "./store";
import type { Page } from "./Sidebar";
import { usd } from "./ui";

interface Props {
  page: Exclude<Page, "chat">;
  data: Data;
  wallet: Wallet;
  spent: (agent: AgentId) => number;
  onUse: (agent: AgentId) => void;
  onLimit: (agent: AgentId, value: number) => void;
  onTheme: (theme: "light" | "dark") => void;
  onClear: () => void;
  onSave: (manifest: Record<string, unknown>) => Promise<void>;
  onDelete: (agent: AgentId) => void;
}

const TITLES = { agents: "Agents", activity: "Activity", limits: "Spending limits", settings: "Settings", about: "About" };
const card = "rounded-[14px] border border-border bg-card p-4";

export function Pages({ page, data, wallet, spent, onUse, onLimit, onTheme, onClear, onSave, onDelete }: Props) {
  const [editing, setEditing] = useState<Agent | "new">();
  return (
    <div className="mx-auto w-full max-w-[720px] px-5 py-8">
      <h1 className="font-instrument-serif text-[34px] leading-10 italic">{TITLES[page]}</h1>

      {page === "agents" && !editing && (
        <button type="button" className="mt-4 h-8 rounded-full border border-border bg-card px-4 text-[13px] hover:bg-accent" onClick={() => setEditing("new")}>+ New agent</button>
      )}
      {page === "agents" && editing && (
        <AgentForm key={editing === "new" ? "new" : editing.id} agent={editing === "new" ? undefined : editing} limit={editing === "new" ? 100 : wallet.limits[editing.id] ?? 0} onSave={onSave} onClose={() => setEditing(undefined)} />
      )}

      {page === "agents" && !editing && (
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {AGENTS.map((agent) => (
            <div key={agent.id} className={card}>
              <p className="font-medium">{agent.name}</p>
              <p className="mt-1 text-[13px] text-muted-foreground">
                {agent.custom ? `${agent.kind === "mcp" ? "MCP server" : agent.kind === "http" ? "HTTP API" : "Demo items"} · ${agent.description}` : `${agent.count} demo options`} · limit {usd(wallet.limits[agent.id] ?? 0)}
              </p>
              {!!agent.manifest?.agents?.length && <p className="mt-1 text-[12px] text-muted-foreground">Sub-agents: {agent.manifest.agents.map((s) => s.name).join(", ")}</p>}
              {agent.error && <p className="mt-1 text-[12px]" style={{ color: "var(--down)" }}>Not running: {agent.error}</p>}
              <div className="mt-3 flex gap-2">
                <button type="button" disabled={!!agent.error} className="h-8 rounded-full bg-primary px-4 text-[13px] text-primary-foreground disabled:opacity-50" onClick={() => onUse(agent.id)}>Start a thread</button>
                <button type="button" className="h-8 rounded-full border border-border px-4 text-[13px] hover:bg-accent" onClick={() => setEditing(agent)}>Edit</button>
                {agent.custom && <button type="button" className="h-8 rounded-full border border-border px-4 text-[13px] hover:bg-accent" onClick={() => onDelete(agent.id)}>Remove</button>}
              </div>
            </div>
          ))}
        </div>
      )}

      {page === "activity" && (
        <ul className="mt-5 grid gap-2">
          {wallet.activity.length === 0 && <li className="text-muted-foreground">Nothing yet.</li>}
          {wallet.activity.map((entry) => (
            <li key={entry.id} className={card + " flex justify-between gap-3 text-[14px]"}>
              <span>{entry.line}</span>
              <time className="shrink-0 text-[12px] text-muted-foreground">{new Date(entry.at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</time>
            </li>
          ))}
        </ul>
      )}

      {page === "limits" && (
        <div className="mt-5 grid gap-3">
          {AGENTS.map((agent) => (
            <label key={agent.id} className={card + " grid gap-2"}>
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{agent.name}</span>
                <span className="flex items-center gap-2 text-[13px] text-muted-foreground">Limit $
                  <input type="number" min={0} className="w-24 rounded-sm border border-border bg-background px-2 py-1 text-foreground" value={wallet.limits[agent.id] ?? 0}
                    onChange={(event) => onLimit(agent.id, Math.max(0, Number(event.target.value) || 0))} />
                </span>
              </span>
              <progress className="h-1.5 w-full accent-[var(--primary)]" max={wallet.limits[agent.id] || 1} value={spent(agent.id)} />
              <span className="text-[12px] text-muted-foreground">{usd(spent(agent.id))} spent</span>
            </label>
          ))}
        </div>
      )}

      {page === "settings" && (
        <div className="mt-5 grid gap-3">
          <AddressCard className={card} />
          <div className={card + " flex items-center justify-between"}>
            <span>Theme</span>
            <select className="rounded-sm border border-border bg-background px-2 py-1" value={data.theme} onChange={(event) => onTheme(event.target.value as "light" | "dark")}>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </div>
          <div className={card + " flex items-center justify-between gap-3"}>
            <span>Threads, activity and limits<small className="block text-[12px] text-muted-foreground">Threads stay in this browser; activity and limits in the local backend.</small></span>
            <button type="button" className="h-8 shrink-0 rounded-full border border-border px-4 text-[13px] hover:bg-accent" onClick={onClear}>Clear all</button>
          </div>
        </div>
      )}

      {page === "about" && (
        <p className="mt-5 text-muted-foreground">
          Agent Harness demo. Replies come from a local model running through egin. All offers are made up and no wallet is connected. Interface based on Scira (AGPL-3.0); some components from Arc UI (MIT).
        </p>
      )}
    </div>
  );
}
