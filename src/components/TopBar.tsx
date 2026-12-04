import { Fragment, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, CaretRight } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

export interface CrumbItem {
  label: string;
  to?: string;
  icon?: ReactNode;
}

/**
 * Barre supérieure Notion (45 px) : fil d’Ariane fixe et actions contextuelles.
 */
export function TopBar({
  trail,
  right,
  backTo,
  className,
}: {
  trail: CrumbItem[];
  right?: ReactNode;
  backTo?: string | (() => void);
  className?: string;
}) {
  const navigate = useNavigate();

  return (
    <header className={cn("notion-topbar", className)} aria-label="Barre de page">
      <div className="flex min-w-0 items-center gap-1.5">
        {backTo && (
          <button
            type="button"
            onClick={() => (typeof backTo === "function" ? backTo() : navigate(backTo))}
            aria-label="Retour"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-rect text-muted transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <ArrowLeft size={15} weight="bold" aria-hidden />
          </button>
        )}
        <nav aria-label="Fil d’Ariane" className="notion-crumb">
          {trail.map((item, idx) => {
            const isLast = idx === trail.length - 1;
            return (
              <Fragment key={`${item.label}-${idx}`}>
                {idx > 0 && (
                  <CaretRight
                    size={12}
                    weight="bold"
                    className="shrink-0 text-muted/70"
                    aria-hidden
                  />
                )}
                {item.to && !isLast ? (
                  <button
                    type="button"
                    onClick={() => navigate(item.to!)}
                    className="notion-crumb-link"
                  >
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </button>
                ) : (
                  <span
                    className={cn(
                      "truncate",
                      isLast ? "notion-crumb-current" : "text-muted",
                    )}
                  >
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </span>
                )}
              </Fragment>
            );
          })}
        </nav>
      </div>
      {right && <div className="flex shrink-0 items-center gap-1.5">{right}</div>}
    </header>
  );
}
