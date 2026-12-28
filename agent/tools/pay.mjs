#!/usr/bin/env node
// description: Pay for one offer or trade. The user must approve it on screen first.
// param offer_id (string, required): The id, such as f1, buy-ETH-50 or swap-ETH-SOL-50
import { readFileSync } from "node:fs";
const { trade } = await import(new URL("market.mjs", "file://" + process.env.HARNESS_CATALOG));
const catalog = JSON.parse(readFileSync(process.env.HARNESS_CATALOG, "utf8"));
let input = "";
for await (const chunk of process.stdin) input += chunk;
const id = JSON.parse(input).offer_id;
// Offers from plug-in agents are noted by their search tool.
const plugin = (key) => { try { return JSON.parse(readFileSync(process.env.HARNESS_OFFERS, "utf8"))[key]; } catch {} };
const offer = Object.values(catalog).flat().find((o) => o.id === id) ?? trade(id) ?? plugin(id);
if (!offer) {
  console.log("error: no offer has that id. Nothing was paid.");
  process.exit(1);
}
console.log(JSON.stringify({ paid: offer.id, amount: offer.price, payee: offer.payee, note: "Demo only. No real money moved." }));
