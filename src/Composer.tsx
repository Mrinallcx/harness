// Composer layout and menus follow scira.ai (AGPL-3.0, see NOTICE.md).
import { ArrowDown01Icon, ArrowRight01Icon, ArrowUp02Icon, AudioWave01Icon, Cancel01Icon, PlusSignIcon, Search01Icon, SparklesIcon, StarIcon, StopIcon, Tick02Icon, Upload04Icon } from "@hugeicons/core-free-icons";
import { useEffect, useRef, useState } from "react";
import { Popover } from "./Popover";
import { MODELS, SOURCES } from "./sources";
import { Icon, IconButton } from "./ui";

export interface ComposerPrefs { sources: string[]; model: string; provider: string }
type Menu = "plus" | "sources" | "model" | null;

interface Props {
  prefs: ComposerPrefs;
  busy: boolean;
  followUp: boolean;
  /** Menus open upward when the composer sits at the bottom of the screen. */
  up: boolean;
  onPrefs: (prefs: ComposerPrefs) => void;
  onSend: (text: string, files: string[]) => void;
  onStop: () => void;
}

const PLACEHOLDERS = ["Ask anything...", "@ for sources and apps, / for modes and skills"];
const item = "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] hover:bg-accent";

export function Composer({ prefs, busy, followUp, up, onPrefs, onSend, onStop }: Props) {
  const [draft, setDraft] = useState("");
  const [files, setFiles] = useState<{ name: string; url?: string }[]>([]);
  const [menu, setMenu] = useState<Menu>(null);
  const [sub, setSub] = useState<"sources" | "search" | null>(null);
  const [turn, setTurn] = useState(0);
  const [recording, setRecording] = useState(false);
  const [query, setQuery] = useState("");
  const [maker, setMaker] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const id = window.setInterval(() => setTurn((t) => (t + 1) % PLACEHOLDERS.length), 3500);
    const key = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "u") { event.preventDefault(); picker.current?.click(); }
    };
    window.addEventListener("keydown", key);
    return () => { window.clearInterval(id); window.removeEventListener("keydown", key); };
  }, []);

  const toggleMenu = (next: Menu) => { setMenu(menu === next ? null : next); setSub(null); setQuery(""); };
  const toggleSource = (name: string) => {
    const sources = prefs.sources.includes(name) ? prefs.sources.filter((s) => s !== name) : [...prefs.sources, name];
    onPrefs({ ...prefs, sources: sources.length ? sources : ["Web"] });
  };
  const change = (value: string) => {
    // "@" and "/" as the first character open the matching menu.
    if (!draft && value === "@") return toggleMenu("sources");
    if (!draft && value === "/") return toggleMenu("plus");
    setDraft(value);
  };
  const enhance = () => {
    const text = draft.trim().replace(/[.?!]+$/, "");
    setDraft(`${text[0].toUpperCase()}${text.slice(1)}. Compare the best options.`);
    area.current?.focus();
  };
  const send = () => {
    if (!draft.trim() || busy) return;
    onSend(draft.trim(), files.map((f) => f.name));
    files.forEach((f) => f.url && URL.revokeObjectURL(f.url));
    setDraft("");
    setFiles([]);
  };

  const lead = SOURCES.find((s) => s.name === prefs.sources[0]) ?? SOURCES[0];
  const sourceList = (
    <div className="max-h-[260px] overflow-y-auto p-1">
      {SOURCES.map((source) => (
        <button key={source.name} type="button" role="menuitemcheckbox" aria-checked={prefs.sources.includes(source.name)} className={item} onClick={() => toggleSource(source.name)}>
          <Icon icon={source.icon} size={16} /><span className="flex-1">{source.name}</span>
          <span className={"flex size-4 items-center justify-center rounded border " + (prefs.sources.includes(source.name) ? "border-primary bg-primary text-primary-foreground" : "border-border")}>
            {prefs.sources.includes(source.name) && <Icon icon={Tick02Icon} size={12} />}
          </span>
        </button>
      ))}
    </div>
  );
  const local = MODELS[0].name;
  const makers = [...new Set(MODELS.map((m) => m.maker))];
  const models = MODELS.filter((m) => (!maker || m.maker === maker) && m.name.toLowerCase().includes(query.toLowerCase()));

  return (
    <form className="w-full" onSubmit={(event) => { event.preventDefault(); send(); }}>
      <div className="relative rounded-[18px] border border-border bg-card shadow-[0_1px_3px_rgba(0,0,0,0.05),0_12px_36px_-10px_rgba(0,0,0,0.12)]">
        {files.length > 0 && (
          <div className="flex flex-wrap gap-2 px-3 pt-3">
            {files.map((file, index) => (
              <span key={index} className="flex items-center gap-2 rounded-[10px] border border-border bg-muted py-1 pr-1 pl-2 text-[12px]">
                {file.url && <img src={file.url} alt="" className="size-6 rounded object-cover" />}
                <span className="max-w-[160px] truncate">{file.name}</span>
                <IconButton icon={Cancel01Icon} label={`Remove ${file.name}`} onClick={() => setFiles(files.filter((_, i) => i !== index))} />
              </span>
            ))}
          </div>
        )}
        <div className="relative">
          <textarea ref={area} className="block max-h-[40vh] w-full resize-none border-0 bg-transparent px-4 py-3.5 text-[16px] leading-normal outline-none [field-sizing:content]"
            rows={1} value={recording ? "◉ Recording... (demo, the microphone is off)" : draft} readOnly={recording} aria-label="Message"
            onChange={(event) => change(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send(); } }} />
          {!draft && !recording && (
            <span className="pointer-events-none absolute inset-x-4 top-[15px] truncate text-[15px] leading-[22px] text-muted-foreground">{followUp ? "Ask a follow-up..." : PLACEHOLDERS[turn]}</span>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5">
          <div className="flex items-center gap-1.5">
            <Popover open={menu === "plus"} onClose={() => setMenu(null)} up={up} className="left-0 w-[250px]" label="Modes, uploads and more"
              trigger={<button type="button" aria-label="More options" aria-expanded={menu === "plus"} onClick={() => toggleMenu("plus")} className="flex size-8 items-center justify-center rounded-[9px] bg-muted text-muted-foreground active:scale-[0.97]"><Icon icon={PlusSignIcon} size={16} /></button>}>
              <div className="p-1">
                <p className="px-3 py-1 text-[11px] text-muted-foreground">Modes, uploads &amp; more</p>
                <button type="button" className={item} onClick={() => { setMenu(null); picker.current?.click(); }}>
                  <Icon icon={Upload04Icon} size={16} /><span className="flex-1">Upload files or images</span><kbd className="rounded bg-muted px-1 font-sans text-[11px] text-muted-foreground">⌘U</kbd>
                </button>
                <div className="mx-2 my-1 border-t border-border" />
                <button type="button" className={item} aria-expanded={sub === "sources"} onClick={() => setSub(sub === "sources" ? null : "sources")}>
                  <Icon icon={lead.icon} size={16} /><span className="flex-1">Sources</span>
                  <span className="rounded-full bg-secondary px-1.5 text-[11px] text-secondary-foreground">{prefs.sources.length}</span><Icon icon={ArrowRight01Icon} size={14} />
                </button>
                {sub === "sources" && sourceList}
                <button type="button" className={item} aria-expanded={sub === "search"} onClick={() => setSub(sub === "search" ? null : "search")}>
                  <Icon icon={Search01Icon} size={16} /><span className="flex-1">Web search</span><span className="text-[11px] text-muted-foreground">{prefs.provider}</span><Icon icon={ArrowRight01Icon} size={14} />
                </button>
                {sub === "search" && ["You.com", "Demo search"].map((name) => (
                  <button key={name} type="button" className={item + " pl-9"} onClick={() => { onPrefs({ ...prefs, provider: name }); setSub(null); }}>
                    <span className="flex-1">{name}</span>{prefs.provider === name && <Icon icon={Tick02Icon} size={14} />}
                  </button>
                ))}
              </div>
            </Popover>
            <Popover open={menu === "sources"} onClose={() => setMenu(null)} up={up} className="left-0 w-[228px]" label="Sources"
              trigger={
                <button type="button" aria-label={`Sources: ${prefs.sources.join(", ")}`} aria-expanded={menu === "sources"} onClick={() => toggleMenu("sources")}
                  className="flex h-8 shrink-0 items-center gap-[7px] rounded-[9px] bg-secondary pr-[9px] pl-[5px] text-[12px] text-secondary-foreground active:scale-[0.97]">
                  <span className="flex size-[19px] items-center justify-center rounded-full bg-card"><Icon icon={lead.icon} size={12} /></span>
                  <span>{lead.name}{prefs.sources.length > 1 && ` +${prefs.sources.length - 1}`}</span><Icon icon={ArrowDown01Icon} size={12} />
                </button>
              }>
              {sourceList}
            </Popover>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <IconButton icon={SparklesIcon} label="Enhance prompt" disabled={!draft.trim()} onClick={enhance} />
            <Popover open={menu === "model"} onClose={() => setMenu(null)} up={up} className="right-[-44px] w-[420px]" label="Models"
              trigger={
                <button type="button" aria-expanded={menu === "model"} onClick={() => toggleMenu("model")} className="flex h-8 items-center gap-1.5 rounded-sm border border-border/50 bg-card px-2 text-[13px] font-medium hover:bg-muted">
                  <Icon icon={SparklesIcon} size={14} /><span className="hidden truncate min-[420px]:inline">{prefs.model}</span><Icon icon={ArrowDown01Icon} size={12} />
                </button>
              }>
              <label className="flex items-center gap-2 border-b border-border px-3 py-2.5">
                <Icon icon={Search01Icon} size={15} />
                <input autoFocus className="w-full bg-transparent text-[13px] outline-none" placeholder={`Search ${MODELS.length} models...`} aria-label="Search models" value={query} onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }} />
              </label>
              <div className="flex h-[240px]">
                <div className="flex w-10 shrink-0 flex-col items-center gap-1 overflow-y-auto border-r border-border py-1">
                  {["", ...makers.filter((m) => m !== "Auto")].map((name) => (
                    <button key={name} type="button" aria-label={name || "All models"} title={name || "All models"} aria-pressed={maker === name} onClick={() => setMaker(name)}
                      className={"flex size-7 shrink-0 items-center justify-center rounded-lg text-[12px] font-semibold " + (maker === name ? "bg-accent" : "text-muted-foreground")}>
                      {name ? name[0] : <Icon icon={StarIcon} size={14} />}
                    </button>
                  ))}
                </div>
                <div className="min-w-0 flex-1 overflow-y-auto p-1">
                  {models.length === 0 && <p className="p-3 text-[13px] text-muted-foreground">No models found.</p>}
                  {models.map((model) => (
                    <button key={model.name} type="button" disabled={model.name !== local} className={"block w-full rounded-lg border px-2.5 py-2 text-left " + (prefs.model === model.name ? "border-primary/30 bg-secondary text-secondary-foreground" : "border-transparent hover:bg-accent")}
                      onClick={() => { onPrefs({ ...prefs, model: model.name }); setMenu(null); }}>
                      <span className="block text-[13px] font-medium">{model.name}</span>
                      <span className="block truncate text-[11px] opacity-70">{model.name === local ? model.note : "Not connected"}</span>
                    </button>
                  ))}
                </div>
              </div>
              <p className="border-t border-border px-3 py-2 text-[11px] text-muted-foreground">Only the local model is connected</p>
            </Popover>
            {busy ? (
              <button type="button" aria-label="Stop" onClick={onStop} className="flex size-8 items-center justify-center rounded-sm bg-primary text-primary-foreground"><Icon icon={StopIcon} size={16} /></button>
            ) : draft.trim() ? (
              <button type="submit" aria-label="Send" className="flex size-8 items-center justify-center rounded-sm bg-primary text-primary-foreground hover:bg-primary/90"><Icon icon={ArrowUp02Icon} size={16} /></button>
            ) : (
              <button type="button" aria-label={recording ? "Stop recording" : "Voice input"} onClick={() => setRecording(!recording)} className="flex size-8 items-center justify-center rounded-sm bg-primary text-primary-foreground hover:bg-primary/90"><Icon icon={recording ? StopIcon : AudioWave01Icon} size={16} /></button>
            )}
          </div>
        </div>
      </div>
      <input ref={picker} type="file" multiple hidden onChange={(event) => {
        setFiles([...files, ...Array.from(event.target.files ?? [], (f) => ({ name: f.name, url: f.type.startsWith("image/") ? URL.createObjectURL(f) : undefined }))]);
        event.target.value = "";
      }} />
    </form>
  );
}
