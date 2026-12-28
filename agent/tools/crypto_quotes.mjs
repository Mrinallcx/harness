#!/usr/bin/env node
// description: Show a crypto price chart with a buy and swap panel. Symbols: BTC, ETH, SOL. All prices are made up.
// safe: true
// param symbol (string): The symbol the user asked about. Leave out if they did not name one.
const { summary, symbols } = await import(new URL("market.mjs", "file://" + process.env.HARNESS_CATALOG));
let input = "";
for await (const chunk of process.stdin) input += chunk;
const list = symbols("crypto");
const wanted = String(JSON.parse(input || "{}").symbol ?? "").toUpperCase();
const s = summary(list.includes(wanted) ? wanted : list[0]);
console.log(JSON.stringify({ agent: "crypto", symbol: s.symbol, price_usd: s.price, change_24h_percent: s.change, available: list, asked_for_unknown: wanted && !list.includes(wanted) ? wanted : undefined }));
