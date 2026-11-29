import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export type EmptyIllustration =
  | "box"
  | "route"
  | "people"
  | "flow"
  | "document"
  | "search"
  | "payment";

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  hint: string;
  action?: ReactNode;
  /** Ilustración opcional; si se omite se muestra el icono circular. */
  illustration?: EmptyIllustration;
};

// Trazo común: 1.5 px, puntas redondas. El contorno usa currentColor (tinta
// suave del tema) y el acento usa el color primario con relleno translúcido.
const INK = "fill-none stroke-current";
const ACCENT = "fill-primary/10 stroke-primary";

function Illustration({ name }: { name: EmptyIllustration }) {
  return (
    <svg
      viewBox="0 0 120 120"
      className="mb-2 size-28 text-muted-foreground/70"
      fill="none"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <ellipse cx="60" cy="104" rx="34" ry="4" className="fill-muted stroke-none" />
      {name === "box" && (
        <>
          <path d="M60 30 92 44v34L60 92 28 78V44Z" className={ACCENT} />
          <path d="M28 44l32 14 32-14M60 58v34" className={INK} />
          <path d="M44 37l32 14v10" className={INK} />
        </>
      )}
      {name === "route" && (
        <>
          <path d="M34 86c-14-4-14-18 0-20s30 2 36-8-12-20 4-26" className={INK} strokeDasharray="4 5" />
          <circle cx="32" cy="86" r="5" className={INK} />
          <path d="M84 24c-9 0-15 6-15 14 0 10 15 24 15 24s15-14 15-24c0-8-6-14-15-14Z" className={ACCENT} />
          <circle cx="84" cy="38" r="5" className={INK} />
        </>
      )}
      {name === "people" && (
        <>
          <circle cx="60" cy="46" r="13" className={ACCENT} />
          <path d="M36 92c0-14 10-24 24-24s24 10 24 24" className={ACCENT} />
          <circle cx="30" cy="54" r="8" className={INK} />
          <path d="M14 88c0-10 7-18 16-18" className={INK} />
          <circle cx="90" cy="54" r="8" className={INK} />
          <path d="M106 88c0-10-7-18-16-18" className={INK} />
        </>
      )}
      {name === "flow" && (
        <>
          <rect x="18" y="22" width="34" height="22" rx="6" className={ACCENT} />
          <rect x="68" y="50" width="34" height="22" rx="6" className={INK} />
          <rect x="18" y="78" width="34" height="22" rx="6" className={INK} />
          <path d="M52 33h8c6 0 8 4 8 10v7M35 44v34" className={INK} />
          <path d="M68 61H56c-4 0-4 3-4 6v11" className={INK} />
        </>
      )}
      {name === "document" && (
        <>
          <path d="M38 20h32l16 16v52a4 4 0 0 1-4 4H38a4 4 0 0 1-4-4V24a4 4 0 0 1 4-4Z" className={ACCENT} />
          <path d="M70 20v16h16M44 54h32M44 66h32M44 78h20" className={INK} />
        </>
      )}
      {name === "search" && (
        <>
          <circle cx="54" cy="52" r="24" className={ACCENT} />
          <path d="m72 70 22 22" className={INK} strokeWidth="3" />
          <path d="M45 48h18M45 58h10" className={INK} />
        </>
      )}
      {name === "payment" && (
        <>
          <rect x="20" y="34" width="80" height="52" rx="8" className={ACCENT} />
          <path d="M20 50h80M32 72h20" className={INK} />
          <circle cx="86" cy="72" r="5" className={INK} />
        </>
      )}
    </svg>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  hint,
  action,
  illustration,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
      {illustration ? (
        <Illustration name={illustration} />
      ) : (
        <span className="mb-1 flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Icon className="size-5" aria-hidden="true" />
        </span>
      )}
      <p className="font-medium">{title}</p>
      <p className="max-w-sm text-sm text-balance text-muted-foreground">
        {hint}
      </p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
