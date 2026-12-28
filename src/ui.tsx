import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";

export const usd = (value: number) => `$${value.toLocaleString("en-US")}`;
export const Icon = ({ icon, size = 18 }: { icon: IconSvgElement; size?: number }) => <HugeiconsIcon icon={icon} size={size} strokeWidth={1.6} />;

export function IconButton({ icon, label, onClick, className = "", disabled }: { icon: IconSvgElement; label: string; onClick?: () => void; className?: string; disabled?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}
      className={"flex size-8 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors enabled:hover:bg-accent enabled:hover:text-foreground disabled:opacity-40 " + className}>
      <Icon icon={icon} size={17} />
    </button>
  );
}
