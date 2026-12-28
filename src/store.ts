// Everything the demo remembers, kept in this browser only.
import { useEffect, useState } from "react";
import type { Offer } from "./api";
import type { AgentId } from "./agents";

export type Message = { id: string; from: string; text: string; send?: string; agent?: AgentId; offers?: Offer[]; paid?: string; symbol?: string; files?: string[]; steps?: Step[]; seconds?: number };
export type Step = { kind: "reasoning"; text: string } | { kind: "tool"; tool: string; query: string; result?: string };
export type Thread = { id: string; title: string; sessionId?: string; messages: Message[] };
export type Data = { threads: Thread[]; theme: "light" | "dark" };

export const uid = () => crypto.randomUUID();
const KEY = "harness-demo-v1";
const initial: Data = { threads: [], theme: "light" };

const load = (): Data => {
  try {
    return { ...initial, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return initial;
  }
};

export function useData() {
  const [data, setData] = useState(load);
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(data));
    document.documentElement.classList.toggle("dark", data.theme === "dark");
    document.documentElement.dataset.theme = data.theme;
  }, [data]);
  return [data, setData, () => setData(initial)] as const;
}
