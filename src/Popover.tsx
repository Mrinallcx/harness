import { useEffect, useRef, type ReactNode } from "react";

interface Props { open: boolean; onClose: () => void; up: boolean; className: string; trigger: ReactNode; label: string; children: ReactNode }

/** A trigger with a floating panel. Closes on Escape or a press outside. */
export function Popover({ open, onClose, up, className, trigger, label, children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const down = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) close.current(); };
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") close.current(); };
    document.addEventListener("pointerdown", down);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", down); document.removeEventListener("keydown", key); };
  }, [open]);
  return (
    <div ref={box} className="relative">
      {trigger}
      {open && (
        <div role="group" aria-label={label}
          className={"absolute z-30 max-w-[calc(100vw-48px)] overflow-hidden rounded-[14px] border border-border bg-popover text-popover-foreground shadow-[0_12px_36px_-10px_rgba(0,0,0,0.25)] " + (up ? "bottom-full mb-2 " : "top-full mt-2 ") + className}>
          {children}
        </div>
      )}
    </div>
  );
}
