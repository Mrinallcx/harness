// What a plug-in agent's search tool does: read its demo items or call its HTTP service, and
// turn the answer into cards. Every offer is noted so that `pay` and the backend can price it.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { lookup, offersFile, readEnv } from "./agents.mjs";

export async function run(id) {
  let input = "";
  for await (const chunk of process.stdin) input += chunk;
  const query = String(JSON.parse(input || "{}").query ?? "").slice(0, 200);
  try {
    const found = lookup(id);
    if (!found) throw new Error("this agent is not set up");
    const { agent, part } = found;
    const s = part.source;
    const owner = agent.id; // a sub-agent's offers count against its agent's limit
    let items = s.items;
    if (s.type === "http") {
      const env = readEnv();
      const fill = (value) => value.replace(/\$\{(\w+)\}/g, (_, name) => env[name] ?? "");
      const url = fill(s.url).replaceAll("{query}", encodeURIComponent(query));
      const headers = Object.fromEntries(Object.entries(s.headers ?? {}).map(([k, v]) => [k, fill(v)]));
      const post = s.method === "POST";
      const response = await fetch(url, {
        method: post ? "POST" : "GET", redirect: "error", signal: AbortSignal.timeout(15000),
        headers: post ? { "content-type": "application/json", ...headers } : headers,
        body: post ? JSON.stringify({ query }) : undefined,
      });
      if (!response.ok) throw new Error(`the service answered ${response.status}`);
      const body = await response.json();
      items = (s.items_path ? s.items_path.split(".").reduce((v, key) => v?.[key], body) : body);
      if (!Array.isArray(items)) return console.log(JSON.stringify({ agent: owner, data: JSON.stringify(body).slice(0, 3000) }));
    }
    const field = (item, name) => item?.[s.fields?.[name] ?? name];
    const offers = items.slice(0, 6).map((item, i) => {
      const price = Number(field(item, "price"));
      return {
        id: `${id}-${String(field(item, "id") ?? i + 1).replace(/[^\w.-]/g, "").slice(0, 40)}`,
        title: String(field(item, "title") ?? field(item, "name") ?? `Result ${i + 1}`).slice(0, 80),
        detail: String(field(item, "detail") ?? item?.description ?? item?.author_name ?? "").slice(0, 160),
        price: Number.isFinite(price) && price > 0 ? price : 0,
        payee: String(field(item, "payee") ?? agent.name).slice(0, 60),
        agent: owner,
      };
    });
    const known = existsSync(offersFile) ? JSON.parse(readFileSync(offersFile, "utf8")) : {};
    for (const offer of offers) known[offer.id] = offer;
    writeFileSync(offersFile, JSON.stringify(known));
    console.log(JSON.stringify({ agent: owner, offers }));
  } catch (error) {
    console.log(`error: ${error.message}`);
    process.exitCode = 1;
  }
}
