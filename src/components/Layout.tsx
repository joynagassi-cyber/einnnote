import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import {
  ArrowLeft,
  Layers,
  CircleCheck,
  Repeat,
  Ellipsis,
  Settings,
  GraduationCap,
  Home,
  X,
  type LucideIcon,
} from "lucide-react";
import { Overlay } from "@/components/Overlay";
import { cn } from "@/lib/utils";
import { useContentStore } from "@/stores/useContentStore";
import { useRail } from "@/lib/useMediaQuery";
import { dueReviewCount } from "@/lib/review";
import { useToast } from "@/stores/useToast";
import { applySettingsToDom, useAppStore } from "@/stores/useAppStore";
import { useNavItems } from "@/stores/useNavStore";
import { resolveItems, splitMobile } from "@/lib/navigation";
import { prefetchRoute } from "@/lib/prefetchRoutes";
import { NavMoreMenu } from "@/components/Fab";
import { useViewNavigate } from "@/lib/useViewNavigate";

/* ------------------------------------------------------------------ */
/* Coquille d’écran                                                    */
/* ------------------------------------------------------------------ */

export function Screen({
  children,
  className,
  withNav = false,
}: {
  children: ReactNode;
  className?: string;
  withNav?: boolean;
}) {
  return (
    <div className={cn("screen", className)}>
      <div className={cn("flex flex-1 flex-col", withNav && "pb-24")}>
        {children}
      </div>
      {withNav && <BottomNav />}
    </div>
  );
}

export function AppBar({
  title,
  back,
  onBack,
  action,
  close,
  className,
  center = true,
}: {
  title?: string;
  back?: boolean;
  onBack?: () => void;
  action?: ReactNode;
  close?: boolean;
  className?: string;
  center?: boolean;
}) {
  const navigate = useViewNavigate();
  return (
    <div className={cn("appbar", className)}>
      {close ? (
        <button
          type="button"
          aria-label="Fermer"
          className="icon-btn"
          onClick={onBack ?? (() => navigate(-1))}
        >
          <X size={24} />
        </button>
      ) : back ? (
        <button
          type="button"
          aria-label="Retour"
          className="icon-btn"
          onClick={onBack ?? (() => navigate(-1))}
        >
          <ArrowLeft size={24} />
        </button>
      ) : (
        <span className="w-11" aria-hidden="true" />
      )}
      {title !== undefined && (
        <div
          className={cn(
            "min-w-0 flex-1 truncate font-serif text-[17px] font-semibold",
            center ? "text-center" : "text-left pl-1",
          )}
        >
          {title}
        </div>
      )}
      <div className={cn("flex shrink-0 items-center gap-1", title === undefined && "ml-auto")}>
        {action}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Navigation mobile                                                   */
/* ------------------------------------------------------------------ */

export function BottomNav() {
  const location = useLocation();
  /* La barre basse est le propre du téléphone : dès qu’un rail latéral est
     affiché (≥ 768 px ou mise en page forcée), deux navigations se
     contrediraient. */
  const rail = useRail();
  const navigate = useViewNavigate();
  const notes = useContentStore((s) => s.notes);
  const questions = useContentStore((s) => s.questions);
  const links = useContentStore((s) => s.links);
  const cards = useContentStore((s) => s.cards);
  const zettel = useContentStore((s) => s.zettel);
  const vaults = useContentStore((s) => s.vaults);
  const projects = useContentStore((s) => s.projects);
  const due = useMemo(
    () => dueReviewCount({ notes, questions, links, cards, zettel, vaults, projects }),
    [notes, questions, links, cards, zettel, vaults, projects],
  );
  const items = useNavItems("mobile");
  const [moreOpen, setMoreOpen] = useState(false);

  const { bar, overflow } = splitMobile(items);
  const destinations = resolveItems(bar);
  const parked = resolveItems(overflow);

  const isActive = (to: string) =>
    to === "/" ? location.pathname === "/" : location.pathname.startsWith(to);

  if (rail) return null;

  return (
    <nav className="bottom-nav" aria-label="Navigation principale">
      <div className="bottom-nav-inner" data-count={destinations.length}>
        {destinations.map((item) => (
          <NavButton
            key={item.id}
            label={item.short}
            icon={item.icon}
            badge={item.id === "review" ? due : undefined}
            active={isActive(item.to)}
            prefetch={item.to}
            onClick={() => navigate(item.to)}
          />
        ))}

        {/* Le surplus des pages activées s’ouvre **vers le haut**, ancré ici :
            pas de feuille, pas de voile, la barre reste visible. */}
        {parked.length > 0 && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setMoreOpen((value) => !value)}
              aria-haspopup="menu"
              aria-expanded={moreOpen}
              className="nav-item"
              data-active={parked.some((item) => isActive(item.to))}
            >
              <span className="relative">
                <Ellipsis size={24} />
              </span>
              <span>Plus</span>
            </button>
            {moreOpen && (
              <NavMoreMenu
                items={parked.map((item) => ({
                  id: item.id,
                  label: item.label,
                  icon: item.icon,
                  hint: item.hint,
                  to: item.to,
                }))}
                onPick={(to) => navigate(to)}
                onClose={() => setMoreOpen(false)}
                active={isActive}
              />
            )}
          </div>
        )}
      </div>
    </nav>
  );
}

function NavButton({
  label,
  icon: LucideIcon,
  badge,
  active,
  onClick,
  prefetch,
}: {
  label: string;
  icon: LucideIcon;
  badge?: number;
  active: boolean;
  onClick: () => void;
  /** Route dont le morceau est préchargé au survol et au focus. */
  prefetch?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      onPointerEnter={prefetch ? () => prefetchRoute(prefetch) : undefined}
      onFocus={prefetch ? () => prefetchRoute(prefetch) : undefined}
      data-active={active}
      aria-current={active ? "page" : undefined}
      className="nav-item"
    >
      <span className="relative">
        <LucideIcon size={24} />
        {badge !== undefined && badge > 0 && (
          <span className="absolute -right-2.5 -top-1.5 min-w-[18px] rounded-full bg-accent px-1 py-0.5 text-center text-[11px] font-bold leading-none text-on-accent">
            {badge}
          </span>
        )}
      </span>
      <span>{label}</span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Feuille du bas                                                      */
/* ------------------------------------------------------------------ */

/**
 * Panneau modal — **délégué à la couche flottante** (`Overlay`).
 *
 * L’API n’a pas bougé : les écrans qui ouvrent une feuille continuent de passer
 * par `Sheet`. Ce qui change est le fond du problème : le rendu passe par un
 * portail unique sur `body`, donc plus aucun ancêtre ne peut l’écraser — et sur
 * bureau c’est une **fenêtre flottante** déplaçable, pas une feuille de
 * téléphone centrée.
 */
export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  labelledBy,
  size = "default",
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  labelledBy?: string;
  size?: "default" | "wide";
  footer?: ReactNode;
}) {
  return (
    <Overlay
      open={open}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      labelledBy={labelledBy}
      size={size}
      footer={footer}
    >
      {children}
    </Overlay>
  );
}

/* ------------------------------------------------------------------ */
/* Segmented control                                                   */
/* ------------------------------------------------------------------ */

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  label?: string;
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          data-active={value === option.value}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Retour visuel                                                       */
/* ------------------------------------------------------------------ */

export function ToastHost() {
  const { message, tone, action, hide } = useToast();
  if (!message) return null;
  return (
    <div className="toast" role="status" aria-live="polite" onClick={hide}>
      {tone === "accent" && <CircleCheck size={18} aria-hidden />}
      <span>{message}</span>
      {action && (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            action.onClick();
            hide();
          }}
          className="ml-2 rounded-md border border-current/25 px-2.5 py-1 text-[12.5px] font-semibold hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  icon: LucideIcon = Layers,
  title,
  description,
  action,
}: {
  icon?: typeof Layers;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-card bg-accent-soft text-accent">
        <LucideIcon size={28} />
      </div>
      <h2 className="font-serif text-[19px] font-semibold">{title}</h2>
      <p className="mt-2 max-w-[38ch] text-[15px] leading-[22px] text-muted">
        {description}
      </p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Synchronisation du thème                                            */
/* ------------------------------------------------------------------ */

export function ThemeSync() {
  const settings = useAppStore((s) => s.settings);

  useEffect(() => {
    applySettingsToDom(settings);
  }, [settings]);

  /* Clavier mobile : on publie la hauteur qu’il occupe pour que les
     barres fixées en bas restent collées au-dessus, pas dessous. */
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const sync = () => {
      const inset = Math.max(
        0,
        window.innerHeight - vv.height - vv.offsetTop,
      );
      document.documentElement.style.setProperty("--kb", `${Math.round(inset)}px`);
      document.documentElement.style.setProperty("--vvh", `${Math.round(vv.height)}px`);
    };
    sync();
    vv.addEventListener("resize", sync);
    vv.addEventListener("scroll", sync);
    return () => {
      vv.removeEventListener("resize", sync);
      vv.removeEventListener("scroll", sync);
    };
  }, []);

  useEffect(() => {
    const queries = [
      window.matchMedia("(prefers-color-scheme: dark)"),
      window.matchMedia("(prefers-contrast: more)"),
      window.matchMedia("(prefers-reduced-motion: reduce)"),
      window.matchMedia("(prefers-reduced-transparency: reduce)"),
    ];
    const listener = () => {
      applySettingsToDom(useAppStore.getState().settings);
    };
    queries.forEach((q) => q.addEventListener("change", listener));
    return () => queries.forEach((q) => q.removeEventListener("change", listener));
  }, []);

  return null;
}
