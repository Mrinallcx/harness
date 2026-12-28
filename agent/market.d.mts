export type Asset = { kind: "crypto" | "stocks"; name: string; price: number; cap: number; volume: number; rank?: number; venue: string };
export type Candle = { time: number; open: number; close: number; high: number; low: number; volume: number };
export type Range = "1D" | "7D" | "1M" | "1Y";
export const ASSETS: Record<string, Asset>;
export const symbols: (kind: Asset["kind"]) => string[];
export const RANGES: Record<Range, number[]>;
export function series(symbol: string, range: Range): Candle[];
