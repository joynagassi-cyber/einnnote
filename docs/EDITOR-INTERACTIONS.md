# Gestes clavier des éditeurs

Contrat d’interaction des surfaces d’écriture d’Einnote. La carte « Outline »
utilise le même éditeur de notes que les autres méthodes ; elle n’est pas
l’ancien outil `src/lib/editor/editorjs/tools/outline.ts` (code non importé).

## Note et Outline

| Geste | Effet | Limites |
| --- | --- | --- |
| `Tab` | Enfonce l’item courant d’une puce, liste numérotée ou tâche | Indentation maximale : 3 niveaux ; un item sans item frère précédent reste à sa place |
| `Maj+Tab` | Remonte l’item d’un niveau | À la racine, le navigateur garde le comportement de focus habituel |

Le geste n’intercepte pas les frappes déjà consommées par une surface (menu
Slash / contrôles de bloc), le menu de tags, les champs texte ni une cellule de
tableau. Les commandes utilisent `changeIndent` de l’adaptateur Domternal ;
les indications Tab/Maj+Tab de la barre et du catalogue sont ainsi reliées au
moteur réel.

## Carte mentale

| Geste | Effet |
| --- | --- |
| `Tab` sur un nœud sélectionné | Crée un enfant et ouvre immédiatement sa fiche d’édition |
| `Entrée` | Même création d’enfant |
| `Maj+Entrée` | Crée un frère (un nœud de même parent) |
| `Entrée` dans le champ Texte | Enregistre le texte nettoyé (`trim`) et ferme la fiche, comme « Terminé » |
| Flèches sur le pupitre latéral | Déplace le focus parmi ses commandes ; `Début` / `Fin` vont à la première / dernière |

La barre nomme maintenant sans ambiguïté « Enfant (Tab) » et « Frère
(Maj+Entrée) ». La navigation du pupitre est roving : un seul de ses contrôles
entre dans l’ordre Tab, tandis que les flèches parcourent aussi les champs de
réglage.

## Tableau blanc

| Geste | Effet |
| --- | --- |
| `Échap` | Quitte Présenter, revient à l’outil Sélection et désélectionne |
| `+` / `-` | Zoom avant / arrière par pas de 10 %, borné à 20–300 % |
| `0` | Réinitialise le facteur de zoom à 100 % |
| Flèches | Déplace les objets sélectionnés d’1 px (16 px avec Maj) ; une rafale continue forme une seule étape Annuler |

Les raccourcis ne s’exécutent pas pendant une composition IME ni depuis un
champ de texte, une liste déroulante ou un élément éditable. Le zoom reste
également disponible par `Ctrl`/`Cmd` + molette ; la molette seule déplace la
vue.

## Vérifications

Les contrats sont exercés dans `src/test/editor-toolbar.test.tsx`,
`src/test/canevas.test.tsx` et `src/test/editors-reference.test.tsx` :
indentation dans les deux sens, création enfant/frère, validation IME-safe,
navigation du pupitre, sortie de présentation, zoom clavier et annulation d’une
rafale de déplacement.
