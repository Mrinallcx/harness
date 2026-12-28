# Add an agent

Either use **Agents → New agent** in the app, or add `agents/<id>.json` and restart the backend.

```json
{
  "name": "Weather agent",
  "description": "Get the weather for a city",
  "examples": ["What is the weather in Dubai?"],
  "limit": 0,
  "source": { "type": "http", "url": "https://api.example.com/search?q={query}", "headers": { "Authorization": "Bearer ${WEATHER_KEY}" }, "items_path": "data.results" }
}
```

`description` is what the model reads to decide when to use the agent. Optional `instructions` adds one more line to its prompt.

## Sources
| type | fields |
|---|---|
| `demo` | `items`: `[{ id, title, detail, price, payee }]` (see `agents/hotels.json`) |
| `http` | `url`, `method` (`GET` reads; `POST` asks the user first), `headers`, `items_path`, `fields` to rename, e.g. `{ "title": "name" }` |
| `mcp` | `url` + `headers`, or `command` + `env` (files only). `safe`: tools that run without asking. `tools`: the only tools allowed |

## Sub-agents
Add up to five under **Edit → Add sub-agent**, or as `"agents": [{ "id", "name", "description", "instructions", "source" }]`. Each becomes an egin subagent with its own instructions and tools, and also gets the parent agent's instructions. A file named after a built-in (`flight.json`, with `"source": { "type": "none" }`) adds instructions and sub-agents to it.

## Keys
Put them in `.env` (see `.env.example`) and refer to them as `${NAME}`. Never write a key in a manifest.

## Rules that always hold
- Results with a `price` get a Buy button. Payment waits for the user and respects the agent's limit.
- MCP tools not listed in `safe`, and `POST` calls, wait for the user.
- An MCP server is someone else's code: add only ones you trust. A `command` server runs on this computer.
- Keep MCP servers small; the local model has little room for long tool lists.
