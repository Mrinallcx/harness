// Plug-in agents. Each file in agents/ describes one; from those files plus agent/ this builds the
// folder egin actually runs. Secrets come only from .env, and only by name (${NAME}).
import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";

export const root = path.resolve(import.meta.dirname, "..");
const source = path.join(root, "agents");
export const build = path.join(root, "server/.egin-agent");
export const offersFile = path.join(build, "offers.json");
export const BUILTIN = ["flight", "shopping", "crypto", "stocks"];
const RESERVED = ["pay", "buy", "swap", "assistant", "task"];

export function readEnv() {
  const file = path.join(root, ".env");
  if (!existsSync(file)) return {};
  return Object.fromEntries(readFileSync(file, "utf8").split("\n").flatMap((line) => {
    const match = /^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    return match ? [[match[1], match[2].replace(/^(["'])(.*)\1$/, "$2")]] : [];
  }));
}

const text = (value, max) => typeof value === "string" && value.trim().length > 0 && value.length <= max;
const secure = (url) => { const u = new URL(url); return u.protocol === "https:" || (u.protocol === "http:" && /^(localhost|127\.0\.0\.1)$/.test(u.hostname)); };

function sourceProblem(s, env) {
  if (!["none", "demo", "http", "mcp"].includes(s?.type)) return "source.type must be none, demo, http or mcp";
  if (s.type === "demo" && !(Array.isArray(s.items) && s.items.length)) return "a demo source needs items";
  if (s.type === "http" && !s.url) return "an http source needs a url";
  if (s.type === "mcp" && !s.url === !s.command) return "an mcp source needs a url or a command";
  if (s.command && !(Array.isArray(s.command) && s.command.every((c) => typeof c === "string"))) return "command must be a list of words";
  if (s.url) { try { if (!secure(s.url.replaceAll(/[{}$]/g, ""))) return "the url must be https (http only for this computer)"; } catch { return "the url is not valid"; } }
  for (const [, name] of JSON.stringify([s.url, s.headers, s.env]).matchAll(/\$\{(\w+)\}/g)) if (!(name in env)) return `add ${name} to the .env file first`;
}

const ID = /^[a-z][a-z0-9]{1,20}$/;
const words = (value) => value === undefined || (typeof value === "string" && value.length <= 2000);

/** Returns what is wrong with a manifest, or nothing. A built-in agent can only get instructions and sub-agents. */
export function problem(id, agent, env = readEnv()) {
  if (!ID.test(id) || RESERVED.includes(id)) return "the id must be 2-21 lower-case letters or digits and not a reserved name";
  if (!text(agent?.name, 40) || !text(agent.description, 300)) return "name and description are required";
  if (!words(agent.instructions)) return "instructions are too long";
  if (!BUILTIN.includes(id) && !(Number.isFinite(agent.limit) && agent.limit >= 0)) return "limit must be a number, 0 or more";
  if (BUILTIN.includes(id) && agent.source?.type !== "none") return "a built-in agent keeps its own source";
  const wrong = sourceProblem(agent.source, env);
  if (wrong) return wrong;
  const subs = agent.agents ?? [];
  if (!Array.isArray(subs) || subs.length > 5) return "at most 5 sub-agents";
  if (new Set(subs.map((s) => s?.id)).size !== subs.length) return "sub-agents need different names";
  for (const sub of subs) {
    if (!ID.test(sub?.id) || !text(sub.name, 40) || !text(sub.description, 300) || !words(sub.instructions)) return "each sub-agent needs a name and when to use it";
    const issue = sourceProblem(sub.source, env);
    if (issue) return `${sub.name}: ${issue}`;
  }
}

/** The source behind a tool: "gym" is an agent, "gym_offers" one of its sub-agents. */
export function lookup(key) {
  const [id, sub] = key.split("_");
  const agent = loadAgents().find((a) => a.id === id && !a.error);
  const part = sub ? agent?.agents?.find((s) => s.id === sub) : agent;
  return part && { agent, part };
}

export function loadAgents() {
  if (!existsSync(source)) return [];
  return readdirSync(source).filter((f) => f.endsWith(".json")).sort().map((file) => {
    const id = file.slice(0, -5);
    try {
      const agent = JSON.parse(readFileSync(path.join(source, file), "utf8"));
      return { id, ...agent, error: problem(id, agent) };
    } catch (error) {
      return { id, name: id, description: "", limit: 0, source: {}, error: error.message };
    }
  });
}

export const saveAgent = (id, agent) => { mkdirSync(source, { recursive: true }); writeFileSync(path.join(source, `${id}.json`), JSON.stringify(agent, null, 2) + "\n"); };
export const removeAgent = (id) => { if (loadAgents().some((a) => a.id === id)) unlinkSync(path.join(source, `${id}.json`)); };
export const toolName = (key, s) => (s.type === "demo" || s.type === "http" ? `${key}_search` : null);
export const isAction = (s) => s.type === "http" && s.method === "POST";

const toml = (value) => JSON.stringify(value);
const table = (object) => `{ ${Object.entries(object).map(([k, v]) => `${toml(k)} = ${toml(v)}`).join(", ")} }`;
const oneLine = (value) => String(value).replace(/\s+/g, " ").trim();

/** Writes one source into an egin folder. Returns the tools it may use and a line for the prompt. */
function connect(dir, key, name, s, about) {
  if (s.type === "mcp") {
    const lines = s.url ? [`url = ${toml(s.url)}`, s.headers && `headers = ${table(s.headers)}`] : [`command = ${toml(s.command)}`, s.env && `env = ${table(s.env)}`];
    lines.push(s.safe && `safe = ${toml(s.safe)}`);
    writeFileSync(path.join(dir, "connections", `${name}.toml`), lines.filter(Boolean).join("\n") + "\n");
    const tools = s.tools?.length ? s.tools.filter((t) => /^[\w.-]+$/.test(t)).map((t) => `${name}__${t}`) : [`${name}__*`];
    return { tools, note: `use the ${name}__ tools.` };
  }
  const tool = toolName(key, s);
  if (!tool) return { tools: [] };
  const file = path.join(dir, "tools", `${tool}.mjs`);
  writeFileSync(file, `#!/usr/bin/env node
// description: ${about}
${isAction(s) ? "" : "// safe: true\n"}// param query (string): What the user is looking for
const { run } = await import(${toml(new URL("connector.mjs", import.meta.url).href)});
await run(${toml(key)});
`);
  chmodSync(file, 0o755);
  return { tools: [tool], note: `call ${tool}.` };
}

function guard(dir, allowed) {
  const file = path.join(dir, "middleware/pre_tool");
  writeFileSync(file, `#!/bin/sh
# Built from the agent list: only these tools may run. No shell, no files.
case "$(/usr/bin/jq -r .tool)" in
  ${allowed.length ? allowed.join("|") : "none"}) exit 0 ;;
  *) echo "that tool is not allowed here"; exit 1 ;;
esac
`);
  chmodSync(file, 0o755);
}

const folders = (dir) => { for (const part of ["tools", "connections", "middleware", "workspace"]) mkdirSync(path.join(dir, part), { recursive: true }); };

export function buildAgent() {
  const agents = loadAgents().filter((a) => !a.error);
  const from = path.join(root, "agent");
  for (const part of ["tools", "connections", "middleware", "subagents"]) rmSync(path.join(build, part), { recursive: true, force: true });
  folders(build);
  cpSync(path.join(from, "tools"), path.join(build, "tools"), { recursive: true });
  for (const file of readdirSync(path.join(build, "tools"))) chmodSync(path.join(build, "tools", file), 0o755);
  copyFileSync(path.join(from, "agent.toml"), path.join(build, "agent.toml"));
  // Sub-agents answer without thinking out loud: it keeps a delegated request quick enough.
  const subConfig = readFileSync(path.join(from, "agent.toml"), "utf8").replace(/^reasoning_effort = .*$/m, 'reasoning_effort = "none"');

  const allowed = ["find_flights", "find_products", "crypto_quotes", "stock_quotes", "pay"];
  const notes = [];
  for (const agent of agents) {
    const about = oneLine(agent.description);
    const own = connect(build, agent.id, agent.id, agent.source, about);
    allowed.push(...own.tools);
    if (own.note) notes.push(`- ${about}: ${own.note} Reply with one short sentence; the screen shows the results. To buy one, call pay with its id.`);
    if (agent.instructions) notes.push(`- For ${agent.name}: ${oneLine(agent.instructions)}`);
    for (const sub of agent.agents ?? []) {
      const key = `${agent.id}_${sub.id}`;
      const dir = path.join(build, "subagents", key);
      folders(dir);
      writeFileSync(path.join(dir, "agent.toml"), subConfig);
      const link = connect(dir, key, key, sub.source, oneLine(sub.description));
      guard(dir, link.tools);
      writeFileSync(path.join(dir, "instructions.md"), [
        `You are ${sub.name}, part of ${agent.name}. ${oneLine(sub.description)}.`,
        agent.instructions, sub.instructions,
        link.note && `To get information, ${link.note} Never invent results.`,
        "Write your answer directly as text, in one or two short sentences. You have no shell and no files: never call bash, read_file, write_file or edit_file.",
        "You cannot pay for anything.",
      ].filter(Boolean).join("\n") + "\n");
      allowed.push("task");
      notes.push(`- ${oneLine(sub.description)}: hand it to the subagent ${key} with the task tool, putting the user's whole request in the prompt. Then pass its answer on briefly.`);
    }
  }

  writeFileSync(path.join(build, "instructions.md"), readFileSync(path.join(from, "instructions.md"), "utf8") + (notes.length ? `\nMore agents:\n${notes.join("\n")}\n` : ""));
  guard(build, [...new Set(allowed)]);
  return agents;
}
