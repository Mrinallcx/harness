// Screen layout follows Scira (AGPL-3.0, see NOTICE.md).
import { Copy01Icon, KeyboardIcon, Menu02Icon, PlusSignIcon, RefreshIcon, Search01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { useEffect, useRef, useState } from "react";
import { AGENTS, agentForTool, setPlugins, type AgentId } from "./agents";
import { approveCall, cancelRun, chat, clearWallet, createAgent, deleteAgent, getAgents, getWallet, putLimits, type AgentEvent, type Offer, type Wallet } from "./api";
import { Button } from "./components/arc/button/button";
import { Dialog, DialogContent } from "./components/arc/dialog/dialog";
import { HoldToConfirm } from "./components/arc/hold-to-confirm/hold-to-confirm";
import { Composer, type ComposerPrefs } from "./Composer";
import { Market } from "./Market";
import { Results } from "./Results";
import { Thinking } from "./Thinking";
import { agentFor, sourceFor } from "./sources";
import { Pages } from "./pages";
import { Sidebar, type Page } from "./Sidebar";
import { addressLine, clearAddress, loadAddress } from "./Address";
import { uid, useData, type Message, type Step, type Thread } from "./store";
import { Icon, IconButton, usd } from "./ui";

const TABS: [string, string[]][] = [
  ["Flights", ["Find a flight to Dubai", "Show me flights for Friday"]],
  ["Shopping", ["Shop for headphones", "Headphones for travel, shop"]],
  ["Crypto", ["Buy some crypto", "Swap to ETH"]],
  ["Stocks", ["Buy a stock", "Show me a share to buy"]],
];

const greeting = () => {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
};

export default function App() {
  const [data, setData, clearData] = useData();
  const [page, setPage] = useState<Page>("chat");
  const [current, setCurrent] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<ComposerPrefs>({ sources: ["Web"], model: "Qwen 3.5 4B", provider: "You.com" });
  const [wide, setWide] = useState(() => matchMedia("(min-width: 768px)").matches);
  const [busy, setBusy] = useState<{ thread: string; label: string; text: string; steps: Step[]; started: number } | null>(null);
  const [wallet, setWallet] = useState<Wallet>({ limits: { flight: 0, shopping: 0, crypto: 0, stocks: 0 }, activity: [] });
  const [problem, setProblem] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [modal, setModal] = useState<"search" | "keys" | "signin" | null>(null);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState(0);
  const [copied, setCopied] = useState("");
  const [pending, setPending] = useState<{ agent: string; offer?: Offer; detail?: string; callId: string } | null>(null);
  const [, setPluginCount] = useState(0);
  const [paid, setPaid] = useState(false);
  const run = useRef<{ abort: AbortController; sessionId?: string } | null>(null);
  const end = useRef<HTMLDivElement>(null);

  const thread = data.threads.find((t) => t.id === current);
  const messages = thread?.messages ?? [];
  const home = page === "chat" && messages.length === 0;
  const spent = (agent: string) => wallet.activity.reduce((sum, e) => sum + (e.agent === agent ? e.amount ?? 0 : 0), 0);
  const left = (agent: AgentId) => (wallet.limits[agent] ?? 0) - spent(agent);

  const refresh = () => getWallet().then((w) => { setWallet(w); setProblem(""); }, () => setProblem("The backend is not running."));
  const plugins = (list: Parameters<typeof setPlugins>[0]) => { setPlugins(list); setPluginCount((n) => n + 1); };
  useEffect(() => { void refresh(); getAgents().then(plugins, () => undefined); }, []);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [messages.length, busy?.text, busy?.steps, current]);

  const go = (next: Page) => { setPage(next); setDrawer(false); };
  const newThread = () => { setCurrent(null); go("chat"); };
  const open = (id: string) => { setCurrent(id); setModal(null); go("chat"); };

  const update = (id: string, change: (t: Thread) => Thread) => setData((d) => ({ ...d, threads: d.threads.map((t) => (t.id === id ? change(t) : t)) }));
  const add = (id: string, message: Omit<Message, "id">) => update(id, (t) => ({ ...t, messages: [...t.messages, { ...message, id: uid() }] }));
  // One turn: send to egin through the backend and follow its events until it is done.
  const turn = async (id: string, sessionId: string | undefined, text: string) => {
    const abort = new AbortController();
    run.current = { abort, sessionId };
    const reply: { from: string; text: string; agent?: AgentId; offers?: Offer[]; paid?: string; symbol?: string } = { from: "Assistant", text: "" };
    const started = Date.now();
    let steps: Step[] = [];
    const show = (label: string) => setBusy({ thread: id, label, text: reply.text, steps, started });
    show("Thinking…");

    const onEvent = (event: AgentEvent) => {
      if (event.type === "session") {
        run.current = { abort, sessionId: event.id };
        update(id, (t) => ({ ...t, sessionId: event.id }));
      } else if (event.type === "reasoning") {
        const last = steps.at(-1);
        steps = last?.kind === "reasoning" ? [...steps.slice(0, -1), { ...last, text: last.text + event.text }] : [...steps, { kind: "reasoning", text: event.text }];
        show("Thinking…");
      } else if (event.type === "token") {
        reply.text += event.text;
        show("Writing…");
      } else if (event.type === "tool_call") {
        const agent = agentForTool(event.args?.agent ?? event.tool);
        if (agent && !reply.offers?.length) reply.from = agent.name;
        reply.text = "";
        steps = [...steps, { kind: "tool", tool: event.tool, query: event.args?.agent?.replace("_", " → ") ?? event.args?.query ?? event.args?.offer_id ?? "" }];
        show(agent ? `${agent.name} is searching…` : "Payment agent is waiting…");
      } else if (event.type === "tool_result") {
        const agent = agentForTool(event.tool);
        let result = "Not done";
        try {
          const output = JSON.parse(event.output);
          result = output.symbol ? output.symbol : output.offers ? `${output.offers.length} options` : output.paid ? `Paid ${usd(output.amount)} to ${output.payee}` : "Done";
        } catch { if ((agent?.custom || event.tool === "task") && !/^error/i.test(event.output)) result = "Done"; }
        const open = steps.findLastIndex((s) => s.kind === "tool" && s.tool === event.tool && !s.result);
        steps = steps.map((s, i) => (i === open && s.kind === "tool" ? { ...s, result } : s));
        if (agent && event.tool !== "task" && !(reply.offers?.length && reply.agent !== agent.id)) {
          try {
            const output = JSON.parse(event.output);
            reply.offers = output.offers;
            reply.symbol = output.symbol;
            reply.agent = agent.id;
            reply.from = agent.name;
          } catch { /* the tool failed; the model's reply explains */ }
        }
        if (event.tool === "pay") {
          reply.from = "Payment agent";
          try { reply.paid = JSON.parse(event.output).paid; } catch { /* denied or failed */ }
          void refresh();
        }
        show("Reading the results…");
      } else if (event.type === "approval_request") {
        setPaid(false);
        const who = AGENTS.find((a) => a.id === (event.offer?.agent ?? event.agent))?.name ?? "An agent";
        setPending({ agent: who, offer: event.offer, detail: event.offer ? undefined : `${event.tool} ${JSON.stringify(event.args ?? {})}`.slice(0, 400), callId: event.call_id });
        show("Waiting for your approval…");
      } else if (event.type === "done") {
        reply.text = event.text || reply.text;
      } else if (event.type === "error") {
        reply.text = `Something went wrong: ${event.message ?? event.error ?? "the agent stopped"}`;
      }
    };

    try {
      await chat(text, sessionId, abort.signal, onEvent);
      if (abort.signal.aborted) return;
      const { paid: paidId, ...message } = reply;
      update(id, (t) => ({
        ...t,
        messages: [
          ...t.messages.map((m) => (paidId && m.offers?.some((o) => o.id === paidId) ? { ...m, paid: paidId } : m)),
          { ...message, steps, seconds: Math.round((Date.now() - started) / 1000), text: message.text || "Here is what I found.", id: uid() },
        ],
      }));
    } catch (error) {
      if (abort.signal.aborted) return;
      add(id, { from: "Assistant", text: `Something went wrong: ${(error as Error).message}` });
    }
    run.current = null;
    setBusy(null);
    // An approved dialog shows its tick for a moment, then gets out of the way.
    if (paidRef.current) setTimeout(() => setPending(null), 1500);
    else setPending(null);
  };

  /** `shown` is what the thread displays; `sent` is what the agent receives. */
  const ask = (shown: string, files: string[] = [], sent = shown, fresh = false) => {
    if (busy) return;
    const thread = fresh ? undefined : data.threads.find((t) => t.id === current);
    const id = thread?.id ?? uid();
    if (!thread) {
      setData((d) => ({ ...d, threads: [{ id, title: shown.slice(0, 60), messages: [] }, ...d.threads] }));
      setCurrent(id);
    }
    const hint = fresh ? undefined : agentFor(prefs.sources);
    const message = hint && sent === shown ? `${sent}\n(Selected source: ${sourceFor(hint)})` : sent;
    add(id, { from: "me", text: shown, send: message, files });
    go("chat");
    void turn(id, thread?.sessionId, message);
  };

  const stop = () => {
    const active = run.current;
    if (!active) return;
    active.abort.abort();
    if (active.sessionId) void cancelRun(active.sessionId);
    if (busy) add(busy.thread, { from: "Assistant", text: "Stopped." });
    run.current = null;
    setBusy(null);
    setPending(null);
  };

  const regenerate = (index: number) => {
    const asked = messages.slice(0, index).reverse().find((m) => m.from === "me");
    if (asked) ask(asked.text, asked.files, asked.send ?? asked.text);
  };

  const copy = (message: Message) => {
    void navigator.clipboard?.writeText(message.text).then(() => setCopied(message.id), () => undefined);
  };

  const paidRef = useRef(false);
  paidRef.current = paid;
  const decide = (allow: boolean) => {
    if (!pending) return;
    setBusy((b) => (b ? { ...b, label: allow ? "Paying…" : "Cancelling…" } : b));
    approveCall(pending.callId, allow).then(refresh, (error: Error) => { setPending(null); setProblem(error.message); });
  };
  const approve = () => {
    if (!pending || paid) return;
    setPaid(true);
    decide(true);
  };
  const goods = pending?.offer?.agent;
  const delivers = !!goods && (goods === "shopping" || !!AGENTS.find((a) => a.id === goods)?.manifest?.delivery);
  const address = delivers ? loadAddress() : null;
  const closePayment = () => {
    if (pending && !paid) decide(false);
    setPending(null);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return;
      const key = event.key.toLowerCase();
      if (key === "k") { event.preventDefault(); setQuery(""); setModal("search"); }
      if (key === "b") { event.preventDefault(); setCollapsed((c) => !c); }
      if (key === "j") { event.preventDefault(); newThread(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const query = matchMedia("(min-width: 768px)");
    const update = () => setWide(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  const setTheme = (theme: "light" | "dark") => setData((d) => ({ ...d, theme }));
  const search = () => { setQuery(""); setDrawer(false); setModal("search"); };
  const sidebar = (isCollapsed: boolean, onCollapse: () => void) => (
    <Sidebar collapsed={isCollapsed} page={page} threads={data.threads} current={current} theme={data.theme} onCollapse={onCollapse}
      onSearch={search} onNew={newThread} onPage={go} onOpen={open} onTheme={setTheme} onSignIn={() => { setDrawer(false); setModal("signin"); }}
      onDelete={(id) => {
        if (busy?.thread === id) stop();
        setData((d) => ({ ...d, threads: d.threads.filter((t) => t.id !== id) }));
        if (current === id) setCurrent(null);
      }} />
  );

  const composer = <Composer prefs={prefs} busy={busy !== null} followUp={messages.length > 0} up={!(home && wide)} onPrefs={setPrefs} onSend={ask} onStop={stop} />;
  const matches = data.threads.filter((t) => [t.title, ...t.messages.map((m) => m.text)].join(" ").toLowerCase().includes(query.toLowerCase()));
  const where = page === "chat" ? thread?.title ?? "Home" : page[0].toUpperCase() + page.slice(1);

  return (
    <div className="flex h-dvh bg-background font-sans text-foreground">
      <div className="hidden p-2 pr-0 md:block">{sidebar(collapsed, () => setCollapsed((c) => !c))}</div>
      {drawer && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div className="p-2">{sidebar(false, () => setDrawer(false))}</div>
          <button type="button" aria-label="Close menu" className="flex-1 bg-black/40" onClick={() => setDrawer(false)} />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-sidebar-border px-3 md:h-[52px] md:px-5">
          <IconButton icon={Menu02Icon} label="Open menu" className="bg-muted md:hidden" onClick={() => setDrawer(true)} />
          <span className="min-w-0 flex-1 truncate text-center text-[13px] text-muted-foreground md:text-left">{where}</span>
          <button type="button" onClick={search} className="hidden h-[34px] w-full max-w-[400px] items-center gap-2 rounded-full border border-border bg-card px-3 text-left text-[13px] text-muted-foreground hover:bg-accent/40 lg:flex">
            <Icon icon={Search01Icon} size={15} /><span className="flex-1">Search everything…</span><kbd className="rounded border border-border px-1 font-sans text-[10px]">⌘K</kbd>
          </button>
          <div className="flex justify-end gap-1.5 md:flex-1">
            <IconButton icon={KeyboardIcon} label="Keyboard shortcuts" className="border border-border bg-card max-md:hidden" onClick={() => setModal("keys")} />
            <IconButton icon={PlusSignIcon} label="New chat" className="bg-muted md:border md:border-border md:bg-card" onClick={newThread} />
          </div>
        </header>

        {problem && <p role="alert" className="m-0 bg-secondary px-4 py-2 text-center text-[13px] text-secondary-foreground">{problem}</p>}
        <main className="min-h-0 flex-1 overflow-y-auto">
          {page !== "chat" ? (
            <Pages page={page} data={data} wallet={wallet} spent={spent} onTheme={setTheme} onClear={() => { stop(); clearData(); clearAddress(); setCurrent(null); clearWallet().then(setWallet, () => setProblem("The backend is not running.")); }}
              onSave={async (manifest) => { stop(); plugins(await createAgent(manifest)); await refresh(); }}
              onDelete={(agent) => { stop(); deleteAgent(agent).then((list) => { plugins(list); void refresh(); }, (error: Error) => setProblem(error.message)); }}
              onUse={(agent) => { setPrefs((p) => ({ ...p, sources: [sourceFor(agent)] })); newThread(); const example = AGENTS.find((a) => a.id === agent)?.examples?.[0]; if (example) ask(example, [], example, true); }}
              onLimit={(agent, value) => putLimits({ ...wallet.limits, [agent]: value }).then(setWallet, () => setProblem("The backend is not running."))} />
          ) : home ? (
            <div className="mx-auto flex h-full w-full max-w-[720px] flex-col px-5 md:block md:pt-[110px]">
              <div className="my-auto flex flex-col gap-1.5 md:hidden">
                <h1 className="font-instrument-serif text-[34px] leading-10 italic">{greeting()}</h1>
                <p className="text-[15px] leading-[22px] text-muted-foreground">Ask anything. The right agent does the work, and you approve every payment.</p>
              </div>
              <h1 className="mb-6 hidden text-center font-be-vietnam-pro text-[48px] leading-[52px] font-light tracking-[-0.05em] md:block">harness</h1>
              <div className="hidden md:block">
                {wide && composer}
                <div role="tablist" aria-label="Examples" className="mt-8 flex gap-1">
                  {TABS.map(([name], index) => (
                    <button key={name} type="button" role="tab" aria-selected={tab === index} onClick={() => setTab(index)}
                      className={"h-7.5 rounded-full px-3 text-[13px] " + (tab === index ? "bg-foreground font-medium text-background" : "text-muted-foreground hover:bg-accent")}>{name}</button>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {[...TABS[tab][1], ...AGENTS.flatMap((a) => (a.error ? [] : a.examples ?? []))].map((text) => (
                    <button key={text} type="button" className="h-8.5 rounded-sm border border-border bg-card px-3 text-[13px] hover:bg-accent/50" onClick={() => ask(text)}>{text}</button>
                  ))}
                </div>
              </div>
              <div className="scroll-fade-x scrollbar-none -mx-5 flex shrink-0 gap-2 overflow-x-auto px-5 pb-1 md:hidden">
                {TABS.map(([name, [text]]) => (
                  <button key={name} type="button" className="flex w-[236px] shrink-0 flex-col gap-1.5 rounded-[14px] bg-muted px-3.5 py-3 text-left" onClick={() => ask(text)}>
                    <span className="font-mono text-[11px] tracking-[0.04em] text-muted-foreground uppercase">{name}</span>
                    <span className="text-[14px] leading-[19px]">{text}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto flex w-full max-w-[720px] flex-col gap-6 px-5 py-6" role="log">
              {messages.map((m, index) => {
                const agent = AGENTS.find((a) => a.id === m.agent);
                return m.from === "me" ? (
                  <div key={m.id}>
                    <p className="font-instrument-serif text-[30px] leading-9 break-words whitespace-pre-wrap">{m.text}</p>
                    {!!m.files?.length && <p className="mt-1 text-[12px] text-muted-foreground">Attached: {m.files.join(", ")}</p>}
                  </div>
                ) : (
                  <div key={m.id}>
                    <span className="font-mono text-[11px] tracking-[0.04em] text-muted-foreground uppercase">{m.from}</span>
                    {!!m.steps?.length && <Thinking steps={m.steps} seconds={m.seconds} />}
                    <p className="mt-1 leading-relaxed">{m.text.replaceAll("\\$", "$")}</p>
                    {agent && m.symbol && (
                      <Market symbol={m.symbol} busy={busy !== null} left={left(agent.id)}
                        onTrade={(shown, id) => ask(shown, [], `Pay for trade ${id}`)} />
                    )}
                    {agent && m.offers && m.offers.length > 0 && (
                      <Results agent={agent.id} offers={m.offers} paid={m.paid} busy={busy !== null} left={left(agent.id)}
                        onPay={(offer) => ask(`Pay for ${offer.title}`, [], `Pay for option ${offer.id} (${offer.title})`)} />
                    )}
                    <div className="mt-1 -ml-2 flex">
                      <IconButton icon={copied === m.id ? Tick02Icon : Copy01Icon} label={copied === m.id ? "Copied" : "Copy"} onClick={() => copy(m)} />
                      {m.from !== "Payment agent" && <IconButton icon={RefreshIcon} label="Try again" disabled={busy !== null} onClick={() => regenerate(index)} />}
                    </div>
                  </div>
                );
              })}
              {busy?.thread === current && (
                <div>
                  <Thinking steps={busy.steps} label={busy.label} started={busy.started} />
                  {busy.text && <p className="mt-1 leading-relaxed">{busy.text.replaceAll("\\$", "$")}</p>}
                </div>
              )}
              <div ref={end} />
            </div>
          )}
        </main>

        {page === "chat" && !(home && wide) && (
          <footer className={"mx-auto w-full max-w-[720px] shrink-0 px-5 pt-2 pb-2 " + ""}>
            {composer}
            <p className="mt-1.5 text-center text-[11px] text-muted-foreground">Made-up data · no real wallet</p>
          </footer>
        )}
      </div>

      <Dialog open={pending !== null} onOpenChange={(o) => { if (!o) closePayment(); }}>
        {pending && (
          <DialogContent title={pending.offer ? (paid ? "Payment approved" : `Pay ${usd(pending.offer.price)}?`) : paid ? "Allowed" : `Allow ${pending.agent} to act?`}
            description={pending.offer ? `${pending.offer.title} · to ${pending.offer.payee} · asked by the Payment agent` : pending.detail}>
            {delivers && <p className="m-0 text-[13px] text-muted-foreground">{address ? `Deliver to: ${addressLine(address)}` : "Add a delivery address before paying for this."}</p>}
            <div className="actions">
              <Button variant="secondary" onClick={closePayment}>{paid ? "Close" : "Reject"}</Button>
              {delivers && !address
                ? <Button onClick={() => { closePayment(); go("settings"); }}>Add address</Button>
                : <HoldToConfirm label={pending.offer ? "Hold to pay" : "Hold to allow"} confirmedLabel="Approved" confirmed={paid} onConfirm={approve} icon={null} />}
            </div>
          </DialogContent>
        )}
      </Dialog>

      <Dialog open={modal === "search"} onOpenChange={(o) => { if (!o) setModal(null); }}>
        <DialogContent title="Search threads">
          <input autoFocus className="w-full rounded-sm border border-border bg-background px-3 py-2 outline-none" placeholder="Search everything…" aria-label="Search threads" value={query} onChange={(event) => setQuery(event.target.value)} />
          <ul className="plain mt-3">
            {matches.length === 0 && <li className="muted">No threads found.</li>}
            {matches.map((t) => <li key={t.id}><button type="button" className="w-full truncate rounded-sm px-2 py-1.5 text-left hover:bg-accent" onClick={() => open(t.id)}>{t.title}</button></li>)}
          </ul>
        </DialogContent>
      </Dialog>

      <Dialog open={modal === "keys"} onOpenChange={(o) => { if (!o) setModal(null); }}>
        <DialogContent title="Keyboard shortcuts">
          <ul className="plain">
            <li><span>Search</span><kbd>⌘K</kbd></li>
            <li><span>New thread</span><kbd>⌘J</kbd></li>
            <li><span>Toggle sidebar</span><kbd>⌘B</kbd></li>
            <li><span>New line</span><kbd>⇧ Enter</kbd></li>
          </ul>
        </DialogContent>
      </Dialog>

      <Dialog open={modal === "signin"} onOpenChange={(o) => { if (!o) setModal(null); }}>
        <DialogContent title="Sign in" description="Accounts are not connected in this demo.">
          <div className="actions"><Button onClick={() => setModal(null)}>Close</Button></div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
