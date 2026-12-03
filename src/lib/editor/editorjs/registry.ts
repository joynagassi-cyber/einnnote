/**
 * Le registre synchrone des outils montés.
 *
 * `editor.save()` est asynchrone, alors que tout le produit (barre, palette,
 * recherche, commandes) raisonne de façon synchrone. Nos outils savent tous
 * sérialiser leur DOM immédiatement : ils s’enregistrent ici, et le moteur peut
 * relire le document sans attendre une promesse.
 *
 * C’est aussi ce qui garde l’`EditorHost` synchrone — donc toutes les commandes
 * existantes — sans toucher aux API publiques d’Editor.js.
 */

export interface SyncTool {
  /** Sérialisation immédiate de l’outil. */
  saveSync(): Record<string, unknown>;
  /** Applique les métadonnées produit (marquage, retrait, alignement…). */
  setMeta?(patch: Record<string, unknown>): void;
  /** Remplace le texte du bloc (insertion programmatique). */
  setText?(text: string): void;
}

const tools = new Map<string, SyncTool>();

export function registerTool(id: string, tool: SyncTool): void {
  tools.set(id, tool);
}

export function unregisterTool(id: string, tool?: SyncTool): void {
  if (!tool || tools.get(id) === tool) tools.delete(id);
}

export function toolFor(id: string): SyncTool | undefined {
  return tools.get(id);
}

/** Utile aux tests : aucun outil d’un éditeur détruit ne doit survivre. */
export function clearToolRegistry(): void {
  tools.clear();
}

export function registeredToolCount(): number {
  return tools.size;
}