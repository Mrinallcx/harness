// Sidebar layout and classes follow Scira (AGPL-3.0, see NOTICE.md).
import { Activity01Icon, AiBrain01Icon, CreditCardIcon, Delete02Icon, InformationCircleIcon, Moon02Icon, PlusSignIcon, Search01Icon, Settings01Icon, SidebarLeftIcon, Sun03Icon } from "@hugeicons/core-free-icons";
import type { Thread } from "./store";
import { Icon, IconButton } from "./ui";

export type Page = "chat" | "agents" | "activity" | "limits" | "settings" | "about";

interface Props {
  collapsed: boolean;
  page: Page;
  threads: Thread[];
  current: string | null;
  theme: "light" | "dark";
  onCollapse: () => void;
  onSearch: () => void;
  onNew: () => void;
  onPage: (page: Page) => void;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
  onTheme: (theme: "light" | "dark") => void;
  onSignIn: () => void;
}

const NAV = [
  ["agents", "Agents", AiBrain01Icon],
  ["activity", "Activity", Activity01Icon],
  ["limits", "Spending limits", CreditCardIcon],
  ["about", "About", InformationCircleIcon],
] as const;

export function Sidebar(p: Props) {
  const wide = !p.collapsed;
  const row = (active: boolean) => "flex h-8 w-full shrink-0 items-center gap-2 rounded-lg px-2 text-[13px] leading-4 font-medium transition-colors hover:bg-accent " + (active ? "bg-accent" : "");
  const label = (text: string) => wide && <span className="truncate">{text}</span>;

  return (
    <aside className={"side flex h-full shrink-0 flex-col justify-between gap-3 overflow-hidden rounded-xl border border-sidebar-border p-3 transition-[width] duration-300 " + (wide ? "w-[260px]" : "w-[58px]")}>
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        <div className={"flex items-center " + (wide ? "justify-between pl-2" : "justify-center")}>
          {wide && <span className="font-be-vietnam-pro text-[22px] leading-6 font-light tracking-[-0.05em]">✦ harness</span>}
          <IconButton icon={SidebarLeftIcon} label={wide ? "Collapse sidebar" : "Expand sidebar"} onClick={p.onCollapse} />
        </div>
        <button type="button" aria-label="Quick search" onClick={p.onSearch} className="side-field flex h-8 shrink-0 items-center gap-2 rounded-full px-2 text-[13px] font-medium text-muted-foreground hover:bg-accent">
          <Icon icon={Search01Icon} size={17} />
          {wide && <><span className="flex-1 text-left">Quick Search</span><kbd className="rounded-sm bg-muted px-1 font-sans text-xs">⌘K</kbd></>}
        </button>
        <button type="button" aria-label="New thread" onClick={p.onNew} className={row(false) + " mb-1.5 border border-sidebar-border bg-card"}>
          <Icon icon={PlusSignIcon} size={17} />{label("New thread")}
        </button>
        <nav className="flex flex-col gap-0.5">
          {NAV.map(([id, text, icon]) => (
            <button key={id} type="button" aria-label={text} title={text} className={row(p.page === id)} onClick={() => p.onPage(id)}>
              <Icon icon={icon} size={17} />{label(text)}
            </button>
          ))}
        </nav>
        {wide && (
          <div className="mt-2 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
            <span className="px-2 py-1 font-mono text-[11px] tracking-[0.04em] text-muted-foreground uppercase">Recent</span>
            {p.threads.length === 0 && <span className="px-2 text-[12px] text-muted-foreground">No threads yet.</span>}
            {p.threads.map((thread) => (
              <div key={thread.id} className={"group flex shrink-0 items-center rounded-lg hover:bg-accent " + (p.page === "chat" && p.current === thread.id ? "bg-accent" : "")}>
                <button type="button" className="h-8 min-w-0 flex-1 truncate px-2 text-left text-[13px]" onClick={() => p.onOpen(thread.id)}>{thread.title}</button>
                <IconButton icon={Delete02Icon} label={`Delete ${thread.title}`} className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100" onClick={() => p.onDelete(thread.id)} />
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <div className={"side-field flex w-fit rounded-full p-1 " + (wide ? "" : "flex-col")}>
          {([["light", Sun03Icon], ["dark", Moon02Icon]] as const).map(([theme, icon]) => (
            <button key={theme} type="button" aria-label={`${theme} mode`} aria-pressed={p.theme === theme} onClick={() => p.onTheme(theme)}
              className={"flex items-center justify-center rounded-full " + (wide ? "size-8 " : "size-6 ") + (p.theme === theme ? "bg-card shadow-sm" : "text-muted-foreground")}>
              <Icon icon={icon} size={16} />
            </button>
          ))}
        </div>
        <button type="button" aria-label="Settings" className={row(p.page === "settings")} onClick={() => p.onPage("settings")}>
          <Icon icon={Settings01Icon} size={17} />{label("Settings")}
        </button>
        {wide && (
          <div className="side-field rounded-xl p-3">
            <p className="m-0 text-[13px] font-medium">Sign in to sync threads</p>
            <p className="mt-1 mb-2.5 text-[12px] leading-4 text-muted-foreground">Wallet and history need an account.</p>
            <button type="button" className="h-8 w-full rounded-full bg-primary text-[13px] font-medium text-primary-foreground hover:bg-primary/90" onClick={p.onSignIn}>Sign in</button>
          </div>
        )}
      </div>
    </aside>
  );
}
