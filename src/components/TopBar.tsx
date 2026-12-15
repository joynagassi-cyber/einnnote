import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ChevronRight,
  Ellipsis,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { BrandLogo } from "@/components/BrandLogo";
import { useViewNavigate } from "@/lib/useViewNavigate";

export interface CrumbItem {
  label: string;
  to?: string;
  icon?: ReactNode;
}

/**
 * Barre supérieure Notion (45 px) : fil d’Ariane fixe et actions contextuelles.
 * Au-delà de 3 niveaux, les niveaux intermédiaires se replient dans un menu « … ».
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
  const navigate = useViewNavigate();
  const [overflowOpen, setOverflowOpen] = useState(false);
  const overflowBtnRef = useRef<HTMLButtonElement>(null);
  const overflowWrapRef = useRef<HTMLDivElement>(null);

  const hasOverflow = trail.length > 3;
  const hiddenTrail = hasOverflow ? trail.slice(1, -1) : [];
  const visibleTrail = hasOverflow
    ? [trail[0], trail[trail.length - 1]]
    : trail;

  useEffect(() => {
    if (!overflowOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!overflowWrapRef.current?.contains(event.target as Node)) {
        setOverflowOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOverflowOpen(false);
        overflowBtnRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [overflowOpen]);

  const renderCrumb = (item: CrumbItem, isLast: boolean) =>
    item.to && !isLast ? (
      <button
        type="button"
        onClick={() => navigate(item.to!)}
        className="notion-crumb-link"
      >
        {item.label === "Einnote" ? <BrandLogo className="topbar-brand-logo" /> : item.icon}
        <span className="truncate">{item.label}</span>
      </button>
    ) : (
      <span
        aria-current={isLast ? "page" : undefined}
        className={cn(
          "truncate",
          isLast ? "notion-crumb-current" : "text-muted",
        )}
      >
        {item.label === "Einnote" ? <BrandLogo className="topbar-brand-logo" /> : item.icon}
        <span className="truncate">{item.label}</span>
      </span>
    );

  return (
    <header className={cn("notion-topbar", className)} aria-label="Barre de page">
      <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
        {backTo && (
          <button
            type="button"
            onClick={() => (typeof backTo === "function" ? backTo() : navigate(backTo))}
            aria-label="Retour"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-rect text-muted transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <ArrowLeft size={15} aria-hidden />
          </button>
        )}
        <nav aria-label="Fil d’Ariane" className="notion-crumb min-w-0 flex-1 overflow-hidden">
          {visibleTrail.map((item, idx) => {
            const isLast = idx === visibleTrail.length - 1;
            return (
              <Fragment key={`${item.label}-${idx}`}>
                {idx > 0 && (
                  <ChevronRight
                    size={12}
                    className="shrink-0 text-muted/70"
                    aria-hidden
                  />
                )}
                {idx === 1 && hasOverflow && (
                  <>
                    <div ref={overflowWrapRef} className="relative">
                      <button
                        ref={overflowBtnRef}
                        type="button"
                        aria-haspopup="menu"
                        aria-expanded={overflowOpen}
                        aria-label="Afficher les niveaux intermédiaires du fil d’Ariane"
                        onClick={() => setOverflowOpen((v) => !v)}
                        className="notion-crumb-link"
                      >
                        <Ellipsis size={14} aria-hidden />
                        <span className="sr-only">…</span>
                      </button>
                      {overflowOpen && (
                        <div
                          role="menu"
                          aria-label="Chemin parent"
                          className="absolute left-0 top-full z-40 mt-1 min-w-[180px] rounded-card border border-line bg-surface p-1 shadow-float"
                        >
                          {hiddenTrail.map((hidden, hIdx) => (
                            <button
                              key={`${hidden.label}-${hIdx}`}
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOverflowOpen(false);
                                if (hidden.to) navigate(hidden.to);
                              }}
                              className="flex w-full items-center gap-2 rounded-field px-2.5 py-1.5 text-left text-[12.5px] text-ink hover:bg-surface-2"
                            >
                              {hidden.icon}
                              <span className="truncate">{hidden.label}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <ChevronRight
                      size={12}
                      className="shrink-0 text-muted/70"
                      aria-hidden
                    />
                  </>
                )}
                {renderCrumb(item, isLast)}
              </Fragment>
            );
          })}
        </nav>
      </div>
      {right && <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">{right}</div>}
    </header>
  );
}
