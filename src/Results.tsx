// Result cards for each area. Every value shown is made-up demo data from the agent's tools.
import { Airplane01Icon, HeadphonesIcon, StarIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import type { AgentId } from "./agents";
import type { Offer } from "./api";
import { Icon, usd } from "./ui";

type Props = { agent: AgentId; offers: Offer[]; paid?: string; busy: boolean; left: number; onPay: (offer: Offer) => void };

const hours = (minutes: number) => `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
const Tag = ({ children }: { children: string }) => <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-secondary-foreground">{children}</span>;

function PayButton({ offer, paid, busy, left, onPay, verb }: Omit<Props, "agent" | "offers"> & { offer: Offer; verb: string }) {
  if (paid === offer.id) return <span className="flex h-8 items-center gap-1 text-[13px] font-medium"><Icon icon={Tick02Icon} size={15} />Paid</span>;
  const over = !paid && offer.price > left;
  return (
    <button type="button" disabled={busy || over || !!paid} onClick={() => onPay(offer)}
      className="h-8 rounded-full bg-primary px-4 text-[13px] font-medium whitespace-nowrap text-primary-foreground enabled:hover:opacity-90 disabled:bg-muted disabled:text-muted-foreground">
      {over ? "Over limit" : verb}
    </button>
  );
}

function Stats({ items }: { items: [string, string, string][] }) {
  return (
    <dl className="m-0 grid grid-cols-3 divide-x divide-border rounded-[14px] border border-border bg-card">
      {items.map(([name, value, note]) => (
        <div key={name} className="min-w-0 px-3 py-2.5">
          <dt className="font-mono text-[10px] tracking-[0.04em] text-muted-foreground uppercase">{name}</dt>
          <dd className="m-0 truncate text-[18px] leading-7 font-medium">{value}</dd>
          <dd className="m-0 truncate text-[11px] text-muted-foreground">{note}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Results(props: Props) {
  const { agent, offers } = props;
  const cheapest = offers.reduce((a, b) => (b.price < a.price ? b : a));

  if (agent === "flight" && offers.every((o) => o.from && o.to)) {
    const fastest = offers.reduce((a, b) => ((b.minutes ?? 1e9) < (a.minutes ?? 1e9) ? b : a));
    return (
      <div className="mt-3 grid gap-2.5">
        <Stats items={[["Cheapest", usd(cheapest.price), cheapest.payee], ["Fastest", hours(fastest.minutes ?? 0), fastest.payee], ["Options", String(offers.length), `${cheapest.from} → ${cheapest.to}`]]} />
        {offers.map((offer) => (
          <article key={offer.id} className="overflow-hidden rounded-[14px] border border-border bg-card">
            <div className="flex items-center gap-2 px-4 pt-3">
              <span className="flex size-7 items-center justify-center rounded-full bg-muted text-[11px] font-medium">{offer.code?.slice(0, 2)}</span>
              <span className="min-w-0 flex-1 truncate text-[13px]">{offer.payee} <span className="text-muted-foreground">· {offer.code}</span></span>
              {offer.id === cheapest.id && <Tag>Cheapest</Tag>}
              {offer.id === fastest.id && <Tag>Fastest</Tag>}
            </div>
            <div className="flex items-center gap-3 px-4 py-3">
              <div><p className="m-0 text-[22px] leading-7 font-medium">{offer.depart}</p><p className="m-0 font-mono text-[11px] text-muted-foreground">{offer.from}</p></div>
              <div className="min-w-0 flex-1 text-center text-muted-foreground">
                <p className="m-0 text-[11px]">{hours(offer.minutes ?? 0)}</p>
                <div className="flex items-center gap-1.5"><span className="h-px flex-1 bg-border" /><Icon icon={Airplane01Icon} size={15} /><span className="h-px flex-1 bg-border" /></div>
                <p className="m-0 text-[11px]">{offer.stops}</p>
              </div>
              <div className="text-right"><p className="m-0 text-[22px] leading-7 font-medium">{offer.arrive}</p><p className="m-0 font-mono text-[11px] text-muted-foreground">{offer.to}</p></div>
            </div>
            <div className="flex items-center gap-3 border-t border-dashed border-border px-4 py-2.5">
              <span className="min-w-0 flex-1 truncate text-[12px] text-muted-foreground">{offer.cabin} · {offer.bag}</span>
              <span className="text-[16px] font-medium">{usd(offer.price)}</span>
              <PayButton {...props} offer={offer} verb="Book" />
            </div>
          </article>
        ))}
      </div>
    );
  }

  if (agent === "shopping" && offers.every((o) => o.rating !== undefined)) {
    const rated = offers.reduce((a, b) => ((b.rating ?? 0) > (a.rating ?? 0) ? b : a));
    return (
      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
        {offers.map((offer) => (
          <article key={offer.id} className="flex flex-col overflow-hidden rounded-[14px] border border-border bg-card">
            <div className="relative flex h-28 items-center justify-center bg-muted text-muted-foreground">
              <Icon icon={HeadphonesIcon} size={52} />
              <span className="absolute top-2 left-2 flex gap-1">{offer.id === cheapest.id && <Tag>Lowest price</Tag>}{offer.rating && offer.id === rated.id ? <Tag>Top rated</Tag> : null}</span>
            </div>
            <div className="flex flex-1 flex-col gap-1.5 p-3">
              <h3 className="m-0 text-[14px] leading-5 font-medium">{offer.title}</h3>
              <p className="m-0 flex items-center gap-1 text-[12px] text-muted-foreground">{offer.rating ? <><Icon icon={StarIcon} size={13} />{offer.rating} ({offer.reviews?.toLocaleString("en-US")}) · </> : null}{offer.payee}</p>
              <p className="m-0 flex flex-wrap gap-1">{offer.specs?.map((spec) => <span key={spec} className="rounded-sm border border-border px-1.5 py-0.5 text-[11px] text-muted-foreground">{spec}</span>)}</p>
              {offer.delivery && <p className="m-0 text-[12px] text-muted-foreground">Arrives in {offer.delivery}</p>}
              <div className="mt-auto flex items-center justify-between pt-1.5">
                <span className="text-[18px] font-medium">{usd(offer.price)}</span>
                <PayButton {...props} offer={offer} verb="Buy" />
              </div>
            </div>
          </article>
        ))}
      </div>
    );
  }

  if (agent !== "crypto" && agent !== "stocks") {
    return (
      <div className="mt-3 divide-y divide-border overflow-hidden rounded-[14px] border border-border bg-card">
        {offers.map((offer) => (
          <article key={offer.id} className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="m-0 text-[14px] font-medium">{offer.title}</p>
              <p className="m-0 text-[12px] text-muted-foreground">{[offer.detail, offer.payee].filter(Boolean).join(" · ")}</p>
            </div>
            {offer.price > 0 && <><span className="text-[15px] font-medium">{usd(offer.price)}</span><PayButton {...props} offer={offer} verb="Buy" /></>}
          </article>
        ))}
      </div>
    );
  }

  return (
    <div className="mt-3 divide-y divide-border overflow-hidden rounded-[14px] border border-border bg-card">
      {offers.map((offer) => (
        <article key={offer.id} className="flex items-center gap-3 px-4 py-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted font-mono text-[10px]">{offer.symbol?.slice(0, 4)}</span>
          <div className="min-w-0 flex-1">
            <p className="m-0 truncate text-[14px] font-medium">{offer.quantity}</p>
            <p className="m-0 truncate text-[12px] text-muted-foreground">{offer.unit} · {offer.payee}</p>
          </div>
          <div className="text-right"><p className="m-0 text-[15px] font-medium">{usd(offer.price)}</p><p className="m-0 text-[11px] text-muted-foreground">{offer.fee}</p></div>
          <PayButton {...props} offer={offer} verb="Buy" />
        </article>
      ))}
    </div>
  );
}
