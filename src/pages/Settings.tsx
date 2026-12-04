import { useNavigate } from "react-router-dom";
import {
  CaretRight,
  Brain,
  CardsThree,
  ChartLineUp,
  CloudArrowUp,
  SquaresFour,
  DownloadSimple,
  Info,
  PaintBrush,
  ShieldCheck,
  SlidersHorizontal,
  Trash,
  WifiSlash,
} from "@phosphor-icons/react";
import { Screen } from "@/components/Layout";
import { TopBar } from "@/components/TopBar";
import { useRail } from "@/lib/useMediaQuery";
import { useContentStore } from "@/stores/useContentStore";

export default function Settings() {
  const navigate = useNavigate();
  const notes = useContentStore((s) => s.notes);
  const trashCount = notes.filter((n) => n.deletedAt).length;

  /* Sur bureau, le rail se réordonne **sur place** (poignée de chaque ligne) et
     contient toutes les pages : un écran de réglages pour choisir ce qu’on
     affiche n’aurait plus rien à décider. Il ne reste donc que sur téléphone,
     où la barre du bas n’a que cinq places. */
  const railVisible = useRail();

  const rows = [
    {
      to: "/settings/appearance",
      icon: PaintBrush,
      title: "Apparence",
      hint: "Thème, accent, canevas, taille du texte",
    },
    {
      to: "/settings/personalization",
      icon: SlidersHorizontal,
      title: "Présentation",
      hint: "Formes, teinte du papier, interligne, largeur de lecture",
    },
    {
      to: "/settings/data",
      icon: DownloadSimple,
      title: "Données et sauvegarde",
      hint: "Fichier protégé, restauration, export",
    },
    {
      to: "/settings/navigation",
      icon: SquaresFour,
      title: "Navigation",
      hint: "Quelles pages dans la barre du bas et dans le rail, dans quel ordre",
    },
    {
      to: "/settings/cards",
      icon: CardsThree,
      title: "Studio des cartes",
      hint: "Éventail, relief, carte image — un réglage d’affichage, pas une page",
    },
    {
      to: "/settings/cloud",
      icon: CloudArrowUp,
      title: "Cloud et synchronisation",
      hint: "Optionnel · 10 $ / mois — vos notes entre appareils",
    },
    {
      to: "/settings/review",
      icon: Brain,
      title: "Révision et rappels",
      hint: "FSRS-5, rétention, plafonds quotidiens, rappel du soir",
    },
    {
      to: "/settings/progress",
      icon: ChartLineUp,
      title: "Mes progrès",
      hint: "Cartes, notes, leçons — calculés localement",
    },
    {
      to: "/settings/trash",
      icon: Trash,
      title: "Corbeille",
      hint:
        trashCount > 0
          ? `${trashCount} note${trashCount > 1 ? "s" : ""} supprimée${trashCount > 1 ? "s" : ""}`
          : "Aucune note supprimée",
    },
    {
      to: "/settings/about",
      icon: Info,
      title: "À propos",
      hint: "Version, promesses, licences",
    },
  ].filter((row) => !(railVisible && row.to === "/settings/navigation"));

  return (
    <Screen withNav className="screen-wide">
      <TopBar
        trail={[
          { label: "Einnote", to: "/" },
          { label: "Réglages" },
        ]}
      />

      <div className="notion-pg max-w-[820px]">
        <header className="mb-5">
          <h1 className="notion-h1">Réglages</h1>
          <p className="mt-1 text-[13.5px] text-muted">
            Préférences locales, apparence, révision et sauvegarde.
          </p>
        </header>

        <div className="notion-callout mb-6" data-tone="accent">
          <ShieldCheck size={19} weight="duotone" className="mt-0.5 shrink-0 text-accent" aria-hidden />
          <div>
            <div className="text-[14px] font-semibold text-ink">Tout reste ici</div>
            <div className="mt-0.5 text-[13px] leading-[19px] text-muted">
              Aucun compte obligatoire, aucun suivi, fonctionne hors ligne. La
              synchronisation cloud est optionnelle et payante.
            </div>
          </div>
        </div>

        <ul className="divide-y divide-line border-y border-line">
          {rows.map(({ to, icon: Icon, title, hint }) => (
            <li key={to}>
              <button
                type="button"
                onClick={() => navigate(to)}
                className="notion-set-row w-full text-left"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-rect bg-surface-2 text-accent" aria-hidden="true">
                  <Icon size={17} weight="duotone" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-semibold text-ink">{title}</span>
                  <span className="mt-0.5 block truncate text-[12.5px] text-muted">
                    {hint}
                  </span>
                </span>
                <CaretRight size={14} className="shrink-0 text-muted" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>

        <p className="mt-6 flex items-start gap-2 text-[12.5px] leading-[18px] text-muted">
          <WifiSlash size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
          L’application n’émet aucune requête réseau pendant l’usage normal. Les
          sauvegardes sont des fichiers que vous gardez.
        </p>
      </div>
    </Screen>
  );
}
