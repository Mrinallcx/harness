// Price chart, stats and trade panel, after Scira's coin and stock cards. All data is made up.
import { useState } from "react";
import { ASSETS, series, symbols, type Candle, type Range } from "../agent/market.mjs";
import { usd } from "./ui";

const money = (value: number) => `$${value.toLocaleString("en-US", { maximumFractionDigits: value < 1000 ? 2 : 0 })}`;
const compact = (value: number) => `$${Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(value)}`;
const when = (time: number, range: Range) =>
  new Date(time).toLocaleString("en-US", range === "1D" || range === "7D" ? { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" } : { month: "short", day: "numeric", year: "numeric" });
const W = 640, H = 220, VOLUME = 38;

function Chart({ candles, range, mode, up }: { candles: Candle[]; range: Range; mode: "line" | "candles"; up: boolean }) {
  const [hover, setHover] = useState<number>();
  const top = Math.max(...candles.map((c) => c.high)), bottom = Math.min(...candles.map((c) => c.low));
  const volume = Math.max(...candles.map((c) => c.volume));
  const step = W / candles.length;
  const x = (i: number) => (i + 0.5) * step;
  const y = (value: number) => 16 + (1 - (value - bottom) / (top - bottom)) * (H - VOLUME - 28);
  const line = candles.map((c, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(c.close).toFixed(1)}`).join("");
  const point = hover === undefined ? undefined : candles[hover];
  const color = up ? "var(--up)" : "var(--down)";
  const at = (clientX: number, box: DOMRect) => setHover(Math.max(0, Math.min(candles.length - 1, Math.floor(((clientX - box.left) / box.width) * candles.length))));

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full touch-pan-y" role="img" aria-label={`Demo price from ${money(candles[0].open)} to ${money(candles.at(-1)!.close)}`}
        onPointerMove={(e) => at(e.clientX, e.currentTarget.getBoundingClientRect())} onPointerDown={(e) => at(e.clientX, e.currentTarget.getBoundingClientRect())} onPointerLeave={() => setHover(undefined)}>
        {[0, 0.5, 1].map((part) => {
          const value = bottom + (top - bottom) * part;
          return (
            <g key={part}>
              <line x1="0" x2={W} y1={y(value)} y2={y(value)} stroke="var(--border)" strokeWidth="1" />
              <text x={W - 2} y={y(value) - 3} textAnchor="end" fontSize="10" fill="var(--muted-foreground)">{money(value)}</text>
            </g>
          );
        })}
        {mode === "line" ? (
          <>
            <path d={`${line}L${x(candles.length - 1)} ${H - VOLUME - 8}L${x(0)} ${H - VOLUME - 8}Z`} fill={color} opacity="0.1" />
            <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
          </>
        ) : candles.map((c, i) => {
          const rise = c.close >= c.open;
          return (
            <g key={c.time} stroke={rise ? "var(--up)" : "var(--down)"} fill={rise ? "var(--card)" : "var(--down)"}>
              <line x1={x(i)} x2={x(i)} y1={y(c.high)} y2={y(c.low)} />
              <rect x={x(i) - step * 0.3} width={step * 0.6} y={y(Math.max(c.open, c.close))} height={Math.max(1, Math.abs(y(c.open) - y(c.close)))} />
            </g>
          );
        })}
        {candles.map((c, i) => (
          <rect key={c.time} x={x(i) - step * 0.35} width={step * 0.7} y={H - (c.volume / volume) * VOLUME} height={(c.volume / volume) * VOLUME} fill="var(--muted-foreground)" opacity={hover === i ? 0.7 : 0.25} />
        ))}
        {hover !== undefined && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1="0" y2={H} stroke="var(--muted-foreground)" strokeDasharray="3 3" />
            <circle cx={x(hover)} cy={y(candles[hover].close)} r="4" fill={color} stroke="var(--card)" strokeWidth="2" />
          </g>
        )}
      </svg>
      {point && hover !== undefined && (
        <div className={"pointer-events-none absolute top-0 rounded-sm border border-border bg-popover px-2 py-1.5 text-[11px] shadow-md " + (hover > candles.length / 2 ? "left-0" : "right-14")}>
          <p className="m-0 text-muted-foreground">{when(point.time, range)}</p>
          <p className="m-0 text-[14px] font-medium">{money(point.close)}</p>
          {mode === "candles" && <p className="m-0 text-muted-foreground">O {money(point.open)} · H {money(point.high)} · L {money(point.low)}</p>}
          <p className="m-0 text-muted-foreground">Vol {compact(point.volume)}</p>
        </div>
      )}
    </div>
  );
}

const pill = (on: boolean) => "h-7 rounded-full px-2.5 text-[12px] " + (on ? "bg-foreground font-medium text-background" : "text-muted-foreground hover:bg-accent");

function Trade({ symbol, busy, left, onTrade }: { symbol: string; busy: boolean; left: number; onTrade: (shown: string, id: string) => void }) {
  const asset = ASSETS[symbol];
  const others = symbols("crypto").filter((s) => s !== symbol);
  const [mode, setMode] = useState<"buy" | "swap">("buy");
  const [amount, setAmount] = useState("50");
  const [to, setTo] = useState(others[0]);
  const value = Number(amount);
  const valid = Number.isInteger(value) && value >= 1 && value <= 99999;
  const got = mode === "swap" ? to : symbol;
  const quantity = valid ? Number((value / ASSETS[got].price).toPrecision(4)) : 0;
  const field = "rounded-sm border border-border bg-background px-2.5 py-2 outline-none focus:border-ring";

  return (
    <div className="border-t border-border p-4">
      {asset.kind === "crypto" && (
        <div role="tablist" aria-label="Trade type" className="mb-3 flex gap-1">
          {(["buy", "swap"] as const).map((m) => <button key={m} type="button" role="tab" aria-selected={mode === m} className={pill(mode === m) + " capitalize"} onClick={() => setMode(m)}>{m}</button>)}
        </div>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-[130px] flex-1 flex-col gap-1 text-[11px] text-muted-foreground">
          {mode === "swap" ? `${symbol} worth (USD)` : "You pay (USD)"}
          <input inputMode="numeric" className={field + " text-[16px] text-foreground"} value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 5))} />
        </label>
        {mode === "swap" && (
          <label className="flex flex-col gap-1 text-[11px] text-muted-foreground">To
            <select className={field + " text-[14px] text-foreground"} value={to} onChange={(e) => setTo(e.target.value)}>{others.map((s) => <option key={s}>{s}</option>)}</select>
          </label>
        )}
        <div className="flex min-w-[130px] flex-1 flex-col gap-1 text-[11px] text-muted-foreground">You get about
          <output className={field + " bg-muted text-[16px] text-foreground"}>{quantity} {got}</output>
        </div>
      </div>
      <div className="mt-2 flex gap-1">
        {["25", "50", "100"].map((v) => <button key={v} type="button" className={pill(amount === v)} onClick={() => setAmount(v)}>${v}</button>)}
      </div>
      <button type="button" disabled={busy || !valid || value > left}
        className="mt-3 h-10 w-full rounded-full bg-primary text-[14px] font-medium text-primary-foreground enabled:hover:opacity-90 disabled:bg-muted disabled:text-muted-foreground"
        onClick={() => mode === "swap"
          ? onTrade(`Swap $${value} of ${symbol} to ${to}`, `swap-${symbol}-${to}-${value}`)
          : onTrade(`Buy $${value} of ${symbol}`, `buy-${symbol}-${value}`)}>
        {!valid ? "Enter an amount" : value > left ? `Over limit · ${usd(Math.max(0, left))} left` : mode === "swap" ? `Swap ${symbol} to ${to}` : `Buy ${symbol}`}
      </button>
      <p className="m-0 mt-2 text-center text-[11px] text-muted-foreground">{asset.venue} · demo only, no fee · you approve before anything moves</p>
    </div>
  );
}

export function Market(props: { symbol: string; busy: boolean; left: number; onTrade: (shown: string, id: string) => void }) {
  const [symbol, setSymbol] = useState(props.symbol);
  const [range, setRange] = useState<Range>("1D");
  const [mode, setMode] = useState<"line" | "candles">("line");
  const asset = ASSETS[symbol];
  const candles = series(symbol, range);
  const change = (candles.at(-1)!.close / candles[0].open - 1) * 100;
  const up = change >= 0;
  const stats: [string, string][] = [
    [`${range} high`, money(Math.max(...candles.map((c) => c.high)))],
    [`${range} low`, money(Math.min(...candles.map((c) => c.low)))],
    ["Market cap", compact(asset.cap)],
    ["24h volume", compact(asset.volume)],
  ];

  return (
    <article className="mt-3 overflow-hidden rounded-[14px] border border-border bg-card">
      <div className="flex gap-1 border-b border-border px-3 py-2">
        {symbols(asset.kind).map((s) => <button key={s} type="button" aria-pressed={s === symbol} className={pill(s === symbol)} onClick={() => setSymbol(s)}>{s}</button>)}
      </div>
      <header className="flex items-start gap-3 px-4 pt-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted font-mono text-[10px]">{symbol.slice(0, 4)}</span>
        <div className="min-w-0 flex-1">
          <p className="m-0 text-[14px] font-medium">{asset.name} <span className="text-muted-foreground">{symbol}{asset.rank ? ` · Rank #${asset.rank}` : ""}</span></p>
          <p className="m-0 flex flex-wrap items-baseline gap-2">
            <span className="text-[26px] leading-9 font-medium">{money(asset.price)}</span>
            <span className="text-[13px] font-medium" style={{ color: up ? "var(--up)" : "var(--down)" }}>{up ? "▲" : "▼"} {Math.abs(change).toFixed(2)}% <span className="font-normal text-muted-foreground">{range}</span></span>
          </p>
        </div>
        <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-secondary-foreground">Demo data</span>
      </header>
      <div className="flex flex-wrap justify-between gap-2 px-3 py-2">
        <div className="flex gap-1">{(["1D", "7D", "1M", "1Y"] as const).map((r) => <button key={r} type="button" aria-pressed={r === range} className={pill(r === range)} onClick={() => setRange(r)}>{r}</button>)}</div>
        <div className="flex gap-1">{(["line", "candles"] as const).map((m) => <button key={m} type="button" aria-pressed={m === mode} className={pill(m === mode) + " capitalize"} onClick={() => setMode(m)}>{m}</button>)}</div>
      </div>
      <div className="px-3"><Chart key={symbol + range} candles={candles} range={range} mode={mode} up={up} /></div>
      <dl className="m-0 grid grid-cols-2 gap-2 p-4 sm:grid-cols-4">
        {stats.map(([name, value]) => (
          <div key={name} className="rounded-sm bg-muted px-2.5 py-2">
            <dt className="text-[10px] text-muted-foreground">{name}</dt>
            <dd className="m-0 text-[13px] font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      <Trade key={symbol} symbol={symbol} busy={props.busy} left={props.left} onTrade={props.onTrade} />
    </article>
  );
}
