import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Le cadre d’un tableau de données.
 *
 * Trois choses que la balise `<table>` seule ne donne pas :
 *
 * 1. **Une région nommée et atteignable au clavier.** Un tableau qui déborde
 *    horizontalement ne défile qu’à la souris si le cadre n’a pas de
 *    `tabindex`. `role="region"` + `aria-label`/`aria-labelledby` laissent un
 *    lecteur d’écran annoncer « Tableau — Par projet, région » avant le contenu.
 * 2. **Des en-têtes qui restent en vue.** `position: sticky` sur `thead` garde
 *    le sens des colonnes quand on descend (et sur le côté quand on défile).
 * 3. **Un empilement sous 640 px.** Chaque ligne devient une fiche : l’en-tête
 *    de colonne est injecté dans la cellule par `::before`, à partir de
 *    `data-label`. Rien à dupliquer dans le balisage.
 *
 * Le tableau garde sa sémantique complète (`thead`, `tbody`, `th`) : le
 * passage en fiches est purement visuel et suit sa propre largeur (conteneur),
 * pas celle de la fenêtre.
 *
 * Voir « Responsive tables » (Modern Web Guidance).
 */
export function DataTable({
  children,
  label,
  className,
  /** Nommé par un titre existant : préféré à `label` quand il y en a un. */
  labelledBy,
  /** Une colonne de libellés (nom, projet…) reste en tête de fiche. */
  rowHeader = true,
}: {
  children: ReactNode;
  label?: string;
  labelledBy?: string;
  className?: string;
  rowHeader?: boolean;
}) {
  return (
    <div
      role="region"
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
      tabIndex={0}
      data-table-scroll
      className={cn(
        "relative w-full overflow-x-auto rounded-rect focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg",
        className,
      )}
    >
      <table className={cn("notion-tbl", rowHeader && "notion-tbl--stack")}>
        {children}
      </table>
    </div>
  );
}
