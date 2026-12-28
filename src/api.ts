import type { Agent, AgentId } from "./agents";

export type Entry = { id: string; at: number; line: string; amount?: number; agent?: AgentId };
export type Wallet = { limits: Record<AgentId, number>; activity: Entry[] };
export type Offer = {
  id: string; title: string; detail: string; price: number; payee: string;
  code?: string; from?: string; to?: string; depart?: string; arrive?: string; minutes?: number; stops?: string; cabin?: string; bag?: string;
  rating?: number; reviews?: number; delivery?: string; specs?: string[];
  agent?: string;
  symbol?: string; quantity?: string; unit?: string; fee?: string;
};

export type AgentEvent =
  | { type: "session"; id: string }
  | { type: "token"; text: string }
  | { type: "reasoning"; text: string }
  | { type: "tool_call"; tool: string; args?: { query?: string; offer_id?: string; agent?: string } }
  | { type: "tool_result"; tool: string; output: string }
  | { type: "approval_request"; call_id: string; tool: string; args?: Record<string, unknown>; agent?: AgentId; offer?: Offer & { agent: AgentId } }
  | { type: "done"; text: string }
  | { type: "error"; message?: string; error?: string }
  | { type: "cancelled" };

const json = (method: string, body: unknown): RequestInit => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const ok = async (response: Response) => {
  if (!response.ok) throw new Error((await response.json().catch(() => null))?.error ?? `backend answered ${response.status}`);
  return response;
};

const agents = async (response: Response): Promise<Agent[]> => (await (await ok(response)).json()).agents;
export const getAgents = async () => agents(await fetch("/api/agents"));
export const createAgent = async (manifest: Record<string, unknown>) => agents(await fetch("/api/agents", json("POST", manifest)));
export const deleteAgent = async (id: string) => agents(await fetch("/api/agents", json("DELETE", { id })));
export const getWallet = async (): Promise<Wallet> => (await ok(await fetch("/api/wallet"))).json();
export const putLimits = async (limits: Wallet["limits"]): Promise<Wallet> => (await ok(await fetch("/api/limits", json("PUT", limits)))).json();
export const clearWallet = async (): Promise<Wallet> => (await ok(await fetch("/api/wallet", json("DELETE", {})))).json();
export const approveCall = async (callId: string, allow: boolean) => void (await ok(await fetch("/api/approve", json("POST", { callId, allow }))));
export const cancelRun = (sessionId: string) => fetch("/api/cancel", json("POST", { sessionId }));

export async function chat(message: string, sessionId: string | undefined, signal: AbortSignal, onEvent: (event: AgentEvent) => void) {
  const response = await ok(await fetch("/api/chat", { ...json("POST", { message, sessionId }), signal }));
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    buffer += value;
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop()!;
    for (const block of blocks) if (block.startsWith("data: ")) onEvent(JSON.parse(block.slice(6)));
  }
}
