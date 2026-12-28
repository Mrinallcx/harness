#!/usr/bin/env node
// description: Search shopping offers. Returns made-up demo offers with their ids.
// safe: true
// param query (string): What the user is looking for
import { readFileSync } from "node:fs";
const catalog = JSON.parse(readFileSync(process.env.HARNESS_CATALOG, "utf8"));
let input = "";
for await (const chunk of process.stdin) input += chunk;
// Only what was asked for: showing headphones for a laptop search would bury a real shop agent.
const words = String(JSON.parse(input || "{}").query ?? "").toLowerCase().match(/[a-z]{3,}/g) ?? [];
const asked = words.filter((w) => !/^(shop|shopping|buy|find|show|some|the|for|product|products|deal|deals|offer|offers|item|items)$/.test(w));
const offers = catalog.shopping.filter((o) => !asked.length || asked.some((w) => `${o.title} ${o.specs.join(" ")}`.toLowerCase().includes(w.replace(/s$/, ""))));
console.log(JSON.stringify({ agent: "shopping", offers }));
