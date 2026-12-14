import { Suspense, type ComponentProps } from "react";
import type { NoteEditor as NoteEditorType } from "@/components/editor/NoteEditor";
import { lazyNamed } from "@/lib/lazyPage";

/**
 * Le cœur de l’éditeur, chargé à la demande.
 *
 * `NoteEditor` est un export **nommé** (pas de `default`) : `React.lazy` ne
 * sait pas l’attendre directement. Cette coquille fait le pont, et porte les
 * types des props pour que l’appelant ne change pas d’une virgule.
 *
 * Pourquoi ici : Domternal/ProseMirror, la coloration syntaxique et les
 * émojis pèsent la majorité du morceau de la route « note ». En les chargeant
 * après le premier rendu, la fiche s’affiche tout de suite et le cartouche de
 * texte arrive juste après — au lieu de tenir tout l’écran en attente.
 *
 * La couture de test (`src/test/lazyPage.eager.tsx`) ne s’applique pas ici :
 * `React.lazy` suspend un tick. Les tests qui lisent l’éditeur immédiatement
 * continuent de passer parce que le module est déjà résolu dans le registre de
 * Vite, mais ils attendront un `findBy*` si besoin. Voir lot G.
 */
type NoteEditorProps = ComponentProps<typeof NoteEditorType>;

const Loaded = lazyNamed<NoteEditorProps>(
  "NoteEditor",
  () => import("@/components/editor/NoteEditor"),
  "NoteEditor",
);

export function NoteEditorLazy(props: NoteEditorProps) {
  return (
    <Suspense fallback={<EditorSkeleton />}>
      <Loaded {...props} />
    </Suspense>
  );
}

/**
 * Repli pendant le chargement du cœur de l’éditeur : il occupe la place du
 * cartouche de texte pour que rien ne bouge à l’arrivée du vrai éditeur.
 */
export function EditorSkeleton() {
  return (
    <div
      className="editor-skeleton"
      role="status"
      aria-live="polite"
      aria-label="Chargement de l’éditeur"
    >
      <i aria-hidden />
      <i aria-hidden />
      <i aria-hidden />
      <i aria-hidden />
    </div>
  );
}
