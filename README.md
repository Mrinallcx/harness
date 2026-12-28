# Agent Harness (demo)

Chat UI → `server/index.mjs` → [egin](https://egin.dev) (`agent/`) → local Ollama model (`qwen3.5:4b`).

## Set up on a new computer
1. Install Node 22 or newer, [Ollama](https://ollama.com) and egin 0.1.7.
2. `ollama pull qwen3.5:4b`
3. `npm install`
4. If egin or Ollama are somewhere else, set `EGIN_BIN` and `OLLAMA_BIN` to their paths.
5. Copy `.env.example` to `.env` if an agent needs a key.

## Run
Double-click `start.command`, or run `node server/index.mjs` and `npm run dev`, then open http://localhost:5173.

Needs egin 0.1.7 in `~/Applications/egin-0.1.7` and Ollama in `~/Applications` (or set `EGIN_BIN` / `OLLAMA_BIN`).

## How payments are guarded
- Only the built-in tools and those of added agents can run (the guard is generated into `server/.egin-agent/`). There is no sandbox beyond that.
- To add an agent or connect a service, see [AGENTS.md](AGENTS.md).
- `pay` always waits for Hold-to-pay. The backend refuses offers the session never showed, and anything over the agent's limit.
- egin's token stays in the backend.

## Demo only
Offers are in `agent/catalog.json`, market prices and charts in `agent/market.mjs`, all made up. No wallet, no sign-in, no real money. The backend has no users: run it on your own computer only.
