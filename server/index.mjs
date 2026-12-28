// The harness backend. It starts the local model and egin, and is the only thing that talks to egin:
// it holds egin's token, checks spending limits and decides which approvals may go through.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { homedir } from "node:os";
import path from "node:path";
import { trade } from "../agent/market.mjs";
import { BUILTIN, build, buildAgent, isAction, loadAgents, offersFile, problem, readEnv, removeAgent, saveAgent, toolName } from "./agents.mjs";

const root = path.resolve(import.meta.dirname, "..");
const PORT = 8790, EGIN_PORT = 8791, OLLAMA = "127.0.0.1:11434";
const EGIN_BIN = process.env.EGIN_BIN ?? path.join(homedir(), "Applications/egin-0.1.7/bin/darwin-arm64/egin");
const OLLAMA_BIN = process.env.OLLAMA_BIN ?? path.join(homedir(), "Applications/Ollama.app/Contents/Resources/ollama");
const catalogPath = path.join(root, "agent/catalog.json");
const catalog = JSON.parse(readFileSync(catalogPath, "utf8"));
const statePath = path.join(root, "server/state.json");
const TOKEN = randomBytes(24).toString("hex");

const fresh = () => ({ limits: { flight: 500, shopping: 100, crypto: 200, stocks: 200 }, activity: [], sessions: {}, shown: {} });
let state = existsSync(statePath) ? { ...fresh(), ...JSON.parse(readFileSync(statePath, "utf8")) } : fresh();
const save = () => writeFileSync(statePath, JSON.stringify(state, null, 2));

const spent = (agent) => state.activity.reduce((sum, e) => sum + (e.agent === agent ? e.amount ?? 0 : 0), 0);
const log = (line, agent, amount) => { state.activity.unshift({ id: randomBytes(6).toString("hex"), at: Date.now(), line, agent, amount }); save(); };
const pluginOffer = (id) => { try { return JSON.parse(readFileSync(offersFile, "utf8"))[id]; } catch { return undefined; } };
const findOffer = (id) => Object.entries(catalog).flatMap(([agent, offers]) => offers.map((o) => ({ ...o, agent }))).find((o) => o.id && o.id === id) ?? trade(id) ?? pluginOffer(id);
const pending = new Map(); // call_id -> { sessionId, offer }
// Offer ids each session has had on screen. A payment can only be asked for one of these.
state.shown ??= {};

// ---- child processes
const children = [];
const start = (command, args, env) => {
  const child = spawn(command, args, { cwd: root, env: { ...process.env, ...env }, stdio: ["ignore", "inherit", "inherit"] });
  child.on("error", (error) => { console.error(`could not start ${command}: ${error.message}`); process.exit(1); });
  children.push(child);
  return child;
};
const stop = () => { children.forEach((c) => c.kill()); process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
process.on("exit", () => children.forEach((c) => c.kill()));

const up = (url) => fetch(url, { signal: AbortSignal.timeout(1500) }).then((r) => r.ok, () => false);
const waitFor = async (url) => {
  for (let i = 0; i < 60; i++) { if (await up(url)) return; await new Promise((r) => setTimeout(r, 500)); }
  throw new Error(`no answer from ${url}`);
};

if (!(await up(`http://${OLLAMA}/api/version`))) {
  start(OLLAMA_BIN, ["serve"], { OLLAMA_HOST: OLLAMA, OLLAMA_NO_CLOUD: "1", OLLAMA_CONTEXT_LENGTH: "8192", OLLAMA_KEEP_ALIVE: "30m" });
  await waitFor(`http://${OLLAMA}/api/version`);
}
// egin runs the folder built from agent/ and agents/. Changing the agent list rebuilds and restarts it.
let engine, plugins = [];
let restarting = Promise.resolve();
const startEngine = () => (restarting = restarting.catch(() => undefined).then(restartEngine));
async function restartEngine() {
  if (engine) {
    const gone = new Promise((resolve) => engine.once("exit", resolve));
    engine.kill();
    await gone;
    children.splice(children.indexOf(engine), 1);
  }
  plugins = buildAgent();
  for (const agent of plugins) state.limits[agent.id] ??= agent.limit ?? 0;
  save();
  engine = start(EGIN_BIN, ["serve", build, "--port", String(EGIN_PORT)], {
    ...readEnv(), EGIN_TOKEN: TOKEN, OLLAMA_KEY: "local", HARNESS_CATALOG: catalogPath, HARNESS_OFFERS: offersFile,
    PATH: `${path.dirname(process.execPath)}:${process.env.PATH}`,
  });
  await waitFor(`http://127.0.0.1:${EGIN_PORT}/health`);
}
await startEngine();

const agentList = () => loadAgents().map(({ id, error, ...manifest }) => ({
  id, error, name: manifest.name, description: manifest.description, examples: manifest.examples ?? [],
  kind: manifest.source?.type, tool: error ? null : toolName(id, manifest.source), count: manifest.source?.items?.length, manifest,
}));
const subNames = () => plugins.flatMap((a) => (a.agents ?? []).map((s) => `${a.id}_${s.id}`));
/** The agent whose outside service a tool would change, if any. */
const actionOwner = (tool) => plugins.find((a) => [[a.id, a.source], ...(a.agents ?? []).map((s) => [`${a.id}_${s.id}`, s.source])]
  .some(([key, s]) => (s.type === "mcp" ? tool.startsWith(`${key}__`) : isAction(s) && tool === toolName(key, s))));

const egin = (route, options = {}) => fetch(`http://127.0.0.1:${EGIN_PORT}${route}`, {
  ...options,
  headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json", ...options.headers },
});
const answer = (sessionId, callId, allow) => egin(`/sessions/${sessionId}/approvals`, { method: "POST", body: JSON.stringify({ call_id: callId, allow }) });

/** Refuses anything still waiting for approval in a session. */
const denyPending = async (sessionId) => {
  for (const [callId, item] of pending) {
    if (item.root !== sessionId) continue;
    pending.delete(callId);
    await answer(item.sessionId, callId, false);
  }
};

// ---- HTTP
const send = (res, status, body) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
const readBody = async (req) => {
  let text = "";
  for await (const chunk of req) { text += chunk; if (text.length > 20_000) throw new Error("request too large"); }
  return JSON.parse(text || "{}");
};

async function chat(req, res, body) {
  const message = typeof body.message === "string" ? body.message.trim().slice(0, 4000) : "";
  if (!message) return send(res, 400, { error: "empty message" });
  let id = body.sessionId;
  if (id && id in state.sessions && !(await egin(`/sessions/${id}`)).ok) delete state.sessions[id];
  if (!id || !(id in state.sessions)) {
    id = (await (await egin("/sessions", { method: "POST", body: "{}" })).json()).id;
    state.sessions[id] = 0;
    save();
  }
  await denyPending(id);
  // Taken before this turn's searches: the user cannot have chosen something not shown yet.
  const seen = new Set(state.shown[id] ?? []);
  const posted = await egin(`/sessions/${id}/messages`, { method: "POST", body: JSON.stringify({ message }) });
  if (!posted.ok) return send(res, 502, { error: `egin refused the message (${posted.status})` });

  const abort = new AbortController();
  res.on("close", () => abort.abort());
  res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
  const emit = (event) => res.write(`data: ${JSON.stringify(event)}\n\n`);
  emit({ type: "session", id });
  // A sub-agent runs as its own session, so its events are read alongside and passed on.
  const followers = [];
  // What the user already decided in this turn, so a model that repeats itself does not ask again.
  const turn = { refused: new Set(), done: new Set(), results: new Map() };

  // Asking again for something already done: end the turn with that result. Refusing instead would
  // make the model report that it never happened, and asking again could charge the user twice.
  const finish = async (tool) => {
    await egin(`/sessions/${id}/cancel`, { method: "POST", body: "{}" });
    emit({ type: "done", text: turn.results.get(tool) ?? "Done." });
    return "over";
  };

  const onApproval = async (session, event) => {
    if (event.tool === "task") return answer(session, event.call_id, subNames().includes(event.args?.agent));
    if (event.tool !== "pay") {
      // A plug-in agent wants to change something on its service: the user decides.
      const agent = actionOwner(event.tool);
      const key = `${event.tool} ${JSON.stringify(event.args)}`;
      if (!agent || turn.refused.has(event.tool)) return answer(session, event.call_id, false);
      if (turn.done.has(key)) return finish(event.tool);
      pending.set(event.call_id, { sessionId: session, root: id, tool: event.tool, agent: agent.id, turn, key });
      return emit({ ...event, agent: agent.id });
    }
    const offer = findOffer(event.args?.offer_id);
    // A trade must be named word for word by the user, on a market they have already been shown.
    const allowed = session === id && offer && (trade(offer.id) ? message.includes(offer.id) && seen.has(offer.agent) : seen.has(offer.id));
    // Right after an action the user allowed, a model may try to "pay" for it too.
    if (!allowed) return turn.last ? finish(turn.last) : answer(session, event.call_id, false);
    if (turn.done.has(`pay ${offer.id}`)) return finish("pay");
    if (turn.refused.has(`pay ${offer.id}`)) return answer(session, event.call_id, false);
    pending.set(event.call_id, { sessionId: session, root: id, offer, turn, key: `pay ${offer.id}` });
    emit({ ...event, offer });
  };

  const onResult = (event) => {
    if (!event.output?.startsWith("error")) {
      let text = String(event.output).slice(0, 300);
      try { const done = JSON.parse(event.output); if (done.paid) text = `Paid $${done.amount} to ${done.payee}.`; else if (done.offers) text = `${done.offers.map((o) => o.title).join(", ")}.`; } catch { /* plain text */ }
      turn.results.set(event.tool, text);
    }
    try {
      const output = JSON.parse(event.output);
      const shown = output.offers?.map((o) => o.id) ?? (output.symbol ? [output.agent] : []);
      state.shown[id] = [...new Set([...(state.shown[id] ?? []), ...shown])];
    } catch { /* not a search result */ }
  };

  const follow = async (session, after) => {
    const main = session === id;
    const events = await egin(`/sessions/${session}/events?after=${after}`, { signal: abort.signal });
    let buffer = "", eventId = 0, started = !main;
    const decoder = new TextDecoder();
    for await (const chunk of events.body) {
      buffer += decoder.decode(chunk, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) {
        if (line.startsWith("id:")) eventId = Number(line.slice(3));
        if (!line.startsWith("data:")) continue;
        const event = JSON.parse(line.slice(5));
        if (main && event.type !== "token" && event.type !== "reasoning" && eventId) state.sessions[id] = eventId;
        if (event.type === "user") started = true;
        if (!started) continue; // leftovers of an earlier, interrupted turn
        const finished = ["done", "error", "cancelled"].includes(event.type);
        if (event.type === "approval_request") { if ((await onApproval(session, event)) === "over") return true; continue; }
        if (event.type === "subagent") followers.push(follow(event.session, 0).catch(() => undefined));
        if (event.type === "tool_result") onResult(event);
        if (/^(bash|read_file|write_file|edit_file)$/.test(event.tool)) continue; // always refused; not worth showing
        const passOn = main ? event.tool !== "task" || event.type !== "approval" : (event.type === "tool_call" || event.type === "tool_result") && /_search$|__/.test(event.tool); // not its refused attempts
        if (passOn) emit(event);
        if (finished) return true;
      }
    }
  };

  try {
    await follow(id, state.sessions[id]);
    await Promise.all(followers);
  } catch (error) {
    if (!abort.signal.aborted) emit({ type: "error", message: String(error.message) });
  }
  abort.abort();
  save();
  res.end();
}

createServer(async (req, res) => {
  try {
    // Only this computer's own pages may call: blocks other sites and DNS rebinding.
    const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/;
    const origin = req.headers.origin;
    if (!local.test(req.headers.host ?? "") || (origin && !local.test(new URL(origin).host))) return send(res, 403, { error: "forbidden" });
    if (req.method !== "GET" && !req.headers["content-type"]?.startsWith("application/json")) return send(res, 415, { error: "send JSON" });

    const route = `${req.method} ${req.url}`;
    if (route === "GET /api/wallet") return send(res, 200, { limits: state.limits, activity: state.activity });
    const body = req.method === "GET" ? {} : await readBody(req);
    if (route === "POST /api/chat") return await chat(req, res, body);
    if (route === "POST /api/approve") {
      const item = pending.get(body.callId);
      if (!item) return send(res, 404, { error: "nothing is waiting for that approval" });
      pending.delete(body.callId);
      const { offer, sessionId } = item;
      // (a sub-agent's request is answered on its own session)
      const allow = body.allow === true;
      if (!offer) {
        if (allow) { item.turn.done.add(item.key); item.turn.last = item.tool; }
        else item.turn.refused.add(item.tool);
        await answer(sessionId, body.callId, allow);
        log(`You ${allow ? "allowed" : "refused"} ${item.tool}`);
        return send(res, 200, { ok: true });
      }
      const over = allow && spent(offer.agent) + offer.price > state.limits[offer.agent];
      if (allow && !over) item.turn.done.add(item.key);
      else item.turn.refused.add(item.key);
      // Counted before anything is awaited, so two approvals at once cannot both fit under the limit.
      if (allow && !over) log(`You approved $${offer.price} to ${offer.payee}`, offer.agent, offer.price);
      else if (!allow) log(`You rejected $${offer.price} to ${offer.payee}`);
      await answer(sessionId, body.callId, allow && !over);
      if (over) { log(`Blocked $${offer.price} to ${offer.payee}: over the limit`); return send(res, 409, { error: "over the spending limit" }); }
      return send(res, 200, { ok: true });
    }
    if (route === "POST /api/cancel") {
      if (!(body.sessionId in state.sessions)) return send(res, 404, { error: "unknown session" });
      await denyPending(body.sessionId);
      await egin(`/sessions/${body.sessionId}/cancel`, { method: "POST", body: "{}" });
      return send(res, 200, { ok: true });
    }
    if (route === "GET /api/agents") return send(res, 200, { agents: agentList() });
    if (route === "POST /api/agents") {
      const { id, ...agent } = body;
      const old = loadAgents().find((a) => a.id === id);
      // Running a program is only for whoever can edit the files, never for a web page: this goes for
      // the agent and each sub-agent. A program already in the file is kept exactly as it is there.
      const parts = [[agent, old], ...(Array.isArray(agent.agents) ? agent.agents : []).map((s) => [s, old?.agents?.find((o) => o.id === s?.id)])];
      for (const [part, previous] of parts) {
        if (part?.source?.type === "mcp" && !part.source.url && previous?.source?.command) part.source = previous.source;
        else if (part?.source?.command || part?.source?.env) return send(res, 400, { error: "add command-based MCP servers by editing agents/<id>.json" });
      }
      const wrong = problem(String(id), agent);
      if (wrong) return send(res, 400, { error: wrong });
      if (old && !body.replace) return send(res, 409, { error: "an agent with that name exists" });
      delete agent.replace;
      saveAgent(id, agent);
      if (!BUILTIN.includes(id)) state.limits[id] = agent.limit;
      await startEngine();
      return send(res, 200, { agents: agentList() });
    }
    if (route === "DELETE /api/agents") {
      removeAgent(String(body.id));
      if (!BUILTIN.includes(body.id)) delete state.limits[body.id];
      await startEngine();
      return send(res, 200, { agents: agentList() });
    }
    if (route === "PUT /api/limits") {
      for (const agent of Object.keys(state.limits)) if (Number.isFinite(body[agent]) && body[agent] >= 0) state.limits[agent] = body[agent];
      save();
      return send(res, 200, { limits: state.limits, activity: state.activity });
    }
    if (route === "DELETE /api/wallet") {
      for (const id of Object.keys(state.sessions)) await egin(`/sessions/${id}`, { method: "DELETE" });
      pending.clear();
      state = fresh();
      for (const agent of plugins) if (!BUILTIN.includes(agent.id)) state.limits[agent.id] = agent.limit;
      save();
      return send(res, 200, { limits: state.limits, activity: state.activity });
    }
    send(res, 404, { error: "not found" });
  } catch (error) {
    console.error(error);
    if (!res.headersSent) send(res, 500, { error: "backend error" });
    else res.end();
  }
}).listen(PORT, "127.0.0.1", () => console.log(`harness backend on http://127.0.0.1:${PORT}`));
