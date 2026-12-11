import { defaultIcons, type IconSet } from "@domternal/core";
import { EINNOTE_TOOLBAR_ICONS } from "@/lib/editor/domternal/extensions/EinnoteActions";
import { LUCIDE_ICON_SET } from "@/lib/editor/domternal/lucideIconSet";

/*
 * Toutes les surfaces Domternal dessinent avec la même ligne.
 *
 * La barre, le menu bulle et le menu « / » acceptent un jeu d’icônes ; mais la
 * poignée de bloc, le menu contextuel et les popovers de lien ou d’image
 * lisent directement le jeu par défaut exporté par Domternal. On remplace donc
 * ce jeu en place, clé pour clé, au chargement du module — avant toute
 * création d’éditeur, puisque la poignée et les popovers copient leurs icônes
 * à leur création. L’opération est idempotente (rechargement à chaud compris).
 */
Object.assign(defaultIcons, LUCIDE_ICON_SET);

/** Jeu complet : Domternal redessiné + commandes propres à Einnote. */
export const DOMTERNAL_ICONS: IconSet = {
  ...defaultIcons,
  ...EINNOTE_TOOLBAR_ICONS,
};
