// The four built-in areas, plus whatever plug-in agents the backend reports.
import catalog from "../agent/catalog.json";

export type AgentId = string;
export interface Agent {
  id: AgentId; name: string; tool: string | null; count?: number;
  custom?: boolean; kind?: string; description?: string; examples?: string[]; error?: string; manifest?: Manifest;
}
export type Source = { type: "none" | "demo" | "http" | "mcp"; url?: string; method?: string; headers?: Record<string, string>; items_path?: string; items?: { id: string; title: string; price: number; detail?: string }[] };
export type SubAgent = { id: string; name: string; description: string; instructions?: string; source: Source };
export type Manifest = SubAgent & { delivery?: boolean; limit?: number; examples?: string[]; agents?: SubAgent[] };

export const BUILTIN: Agent[] = ([
  ["flight", "Flight agent", "find_flights"],
  ["shopping", "Shopping agent", "find_products"],
  ["crypto", "Crypto agent", "crypto_quotes"],
  ["stocks", "Stock agent", "stock_quotes"],
] as const).map(([id, name, tool]) => ({ id, name, tool, count: catalog[id].length }));

export let AGENTS: Agent[] = BUILTIN;
/** A built-in agent can have a file too: it only adds instructions and sub-agents. */
export const setPlugins = (plugins: Agent[]) => {
  const extra = (id: string) => plugins.find((p) => p.id === id);
  AGENTS = [
    ...BUILTIN.map((b) => ({ ...b, manifest: extra(b.id)?.manifest, error: extra(b.id)?.error })),
    ...plugins.filter((p) => !BUILTIN.some((b) => b.id === p.id)).map((p) => ({ ...p, custom: true })),
  ];
};

/** MCP tools are named <agent>__<tool>; the others have one tool each. */
export const agentForTool = (tool: string) => AGENTS.find((a) => a.tool === tool) ?? AGENTS.find((a) => tool.startsWith(`${a.id}_`));
