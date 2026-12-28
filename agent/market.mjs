// Made-up market data. Nothing here is a real price. Used by the tools, the backend and the screen.
export const ASSETS = {
  BTC: { kind: "crypto", name: "Bitcoin", price: 95000, cap: 1.88e12, volume: 41e9, rank: 1, venue: "Demo DEX" },
  ETH: { kind: "crypto", name: "Ethereum", price: 3000, cap: 361e9, volume: 18e9, rank: 2, venue: "Demo DEX" },
  SOL: { kind: "crypto", name: "Solana", price: 180, cap: 86e9, volume: 4.2e9, rank: 3, venue: "Demo DEX" },
  ACME: { kind: "stocks", name: "Acme Corp", price: 42, cap: 8.4e9, volume: 120e6, venue: "Demo Broker" },
  GLOBEX: { kind: "stocks", name: "Globex", price: 57, cap: 23e9, volume: 310e6, venue: "Demo Broker" },
};
export const symbols = (kind) => Object.keys(ASSETS).filter((s) => ASSETS[s].kind === kind);

export const RANGES = { "1D": [48, 30 * 60e3, 0.004], "7D": [56, 3 * 3600e3, 0.009], "1M": [60, 12 * 3600e3, 0.017], "1Y": [52, 7 * 86400e3, 0.045] };
const DEMO_NOW = Date.UTC(2026, 11, 23, 12);

/** The same symbol and range always give the same made-up candles, ending at the demo price. */
export function series(symbol, range) {
  const [count, step, swing] = RANGES[range];
  let seed = [...symbol + range].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  let close = ASSETS[symbol].price;
  const candles = [];
  for (let i = 0; i < count; i++) {
    const open = close / (1 + (random() - 0.48) * swing * 2);
    candles.unshift({
      time: DEMO_NOW - i * step, open, close,
      high: Math.max(open, close) * (1 + random() * swing * 0.7),
      low: Math.min(open, close) * (1 - random() * swing * 0.7),
      volume: (ASSETS[symbol].volume / count) * (0.4 + random() * 1.3),
    });
    close = open;
  }
  return candles;
}

export function summary(symbol) {
  const day = series(symbol, "1D");
  const change = (day.at(-1).close / day[0].open - 1) * 100;
  return { symbol, ...ASSETS[symbol], change: Math.round(change * 100) / 100 };
}

/** Trade ids: buy-ETH-50 spends $50 on ETH; swap-ETH-SOL-50 turns $50 of ETH into SOL. */
export function trade(id) {
  const match = /^(?:buy-([A-Z]+)|swap-([A-Z]+)-([A-Z]+))-(\d{1,5})$/.exec(String(id));
  if (!match) return;
  const [, bought, sold, got, amount] = match;
  const to = ASSETS[bought ?? got], from = sold ? ASSETS[sold] : undefined;
  const usd = Number(amount);
  if (!to || usd < 1 || (sold && (!from || sold === got || from.kind !== "crypto" || to.kind !== "crypto"))) return;
  const quantity = (value, symbol) => `${Number((value / ASSETS[symbol].price).toPrecision(4))} ${symbol}`;
  return {
    id, agent: to.kind, price: usd, payee: to.venue,
    title: sold ? `Swap ${quantity(usd, sold)} for ${quantity(usd, got)}` : `Buy ${quantity(usd, bought)}`,
    detail: "Demo price · no fee",
  };
}
