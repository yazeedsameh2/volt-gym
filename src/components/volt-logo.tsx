import { cn } from "@/lib/utils";

interface Props {
  className?: string;
  showWordmark?: boolean;
  size?: number;
}

export function VoltLogo({ className, showWordmark = true, size = 32 }: Props) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <span
        className="relative inline-flex items-center justify-center rounded-lg volt-gradient volt-glow"
        style={{ width: size, height: size }}
      >
        <svg
          viewBox="0 0 24 24"
          className="text-white"
          style={{ width: size * 0.62, height: size * 0.62 }}
          fill="currentColor"
          aria-hidden
        >
          <path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z" />
        </svg>
      </span>
      {showWordmark && (
        <div className="leading-none">
          <div className="font-black text-lg tracking-[0.18em] text-foreground">VOLT</div>
          <div className="text-[9px] uppercase tracking-[0.28em] text-muted-foreground mt-0.5">Gym ERP</div>
        </div>
      )}
    </div>
  );
}