// The "Thinking" timeline, following the one on scira.ai.
import { AiBrain01Icon, Airplane01Icon, ArrowDown01Icon, Bitcoin01Icon, ChartLineData01Icon, CreditCardIcon, InfinityIcon, ShoppingBag01Icon } from "@hugeicons/core-free-icons";
import { useEffect, useRef, useState } from "react";
import { agentForTool } from "./agents";
import type { Step } from "./store";
import { Icon } from "./ui";

const TOOLS = {
  find_flights: ["Flight search", Airplane01Icon],
  find_products: ["Product search", ShoppingBag01Icon],
  crypto_quotes: ["Crypto quotes", Bitcoin01Icon],
  stock_quotes: ["Stock quotes", ChartLineData01Icon],
  pay: ["Payment", CreditCardIcon],
  task: ["Sub-agent", AiBrain01Icon],
} as const;

function Reasoning({ text, live, number }: { text: string; live: boolean; number: number }) {
  const [open, setOpen] = useState(true);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (live && box.current) box.current.scrollTop = box.current.scrollHeight; }, [text, live]);
  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex items-center gap-1 text-[13px]">
        <span className={live ? "animate-pulse text-muted-foreground" : ""}>{live ? "Thinking…" : `Reasoning · ${number}`}</span>
        <span className={"text-muted-foreground transition-transform " + (open ? "" : "-rotate-90")}><Icon icon={ArrowDown01Icon} size={13} /></span>
      </button>
      {open && (
        <div ref={box} className="mt-2 max-h-[150px] overflow-y-auto rounded-[10px] border border-border bg-muted/50 px-3 py-2 text-[12px] leading-relaxed whitespace-pre-wrap text-muted-foreground">
          {text.trim()}
        </div>
      )}
    </div>
  );
}

/** Live while `started` is given; afterwards it folds into "Thought for 8s". */
export function Thinking({ steps, seconds, label, started }: { steps: Step[]; seconds?: number; label?: string; started?: number }) {
  const live = started !== undefined;
  const [choice, setChoice] = useState<boolean>();
  const [, tick] = useState(0);
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(timer);
  }, [live]);
  const open = choice ?? live;
  const elapsed = live ? Math.floor((Date.now() - started) / 1000) : seconds;
  let reasoning = 0;

  return (
    <div className="my-2">
      <button type="button" aria-expanded={open} onClick={() => setChoice(!open)} className="flex items-center gap-2 text-[13px] text-muted-foreground">
        <span className={live ? "animate-pulse" : ""}><Icon icon={InfinityIcon} size={17} /></span>
        <span className={live ? "animate-pulse" : ""}>{live ? label : "Thought for"}</span>
        <span className="font-mono text-[11px]">{elapsed}s</span>
        <span className={"transition-transform " + (open ? "" : "-rotate-90")}><Icon icon={ArrowDown01Icon} size={13} /></span>
      </button>
      {open && steps.length > 0 && (
        <ol className="m-0 mt-2 list-none p-0">
          {steps.map((step, index) => {
            const [name, icon] = step.kind === "tool" ? TOOLS[step.tool as keyof typeof TOOLS] ?? [agentForTool(step.tool)?.name ?? step.tool, AiBrain01Icon] : ["", AiBrain01Icon];
            return (
              <li key={index} className="relative flex gap-2.5 pb-3 last:pb-1">
                {index < steps.length - 1 && <span aria-hidden className="absolute top-5 bottom-0 left-[7.5px] w-px bg-border" />}
                <span className="mt-0.5 shrink-0 text-muted-foreground"><Icon icon={icon} size={16} /></span>
                <div className="min-w-0 flex-1">
                  {step.kind === "reasoning" ? (
                    <Reasoning text={step.text} number={++reasoning} live={live && index === steps.length - 1} />
                  ) : (
                    <div className="flex items-baseline justify-between gap-3 text-[13px]">
                      <span className={live && !step.result ? "animate-pulse text-muted-foreground" : ""}>{name}</span>
                      <span className="truncate text-muted-foreground">{[step.query, step.result].filter(Boolean).join(" · ")}</span>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
