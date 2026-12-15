# Rapport de vérification — Journaux Einnnote

- **Plateforme ciblée** : Web
- **Langue de l’interface** : français
- **Date** : 12/12/2026
- **Agent** : Arena Agent Mode
- **Règles applicables** : 57, dont 26 bloquantes
- **Périmètre lu par le vérificateur** : `src/pages/Journals.tsx`, `src/index.css`, `index.html`

## 1. Vérifié mécaniquement

Le vérificateur `agent_check.py` a décidé 9 règles par lecture de ces fichiers. Ses résultats vérifiables sont :

| Règle | Résultat | Preuve |
|---|---|---|
| G01 | Vérifié | `index.html` déclare `lang="fr"`. |
| H02 | Vérifié | Le fichier analysé contient 1 élément `<img>` et il porte un texte alternatif. |
| H03 | Vérifié | Les 38 boutons analysés ont du texte ou un nom accessible. |
| F01 | Vérifié | Les 16 champs `<input>` visibles analysés ont un crochet de nommage (`aria-label`, `aria-labelledby` ou `id`). |
| I03 | Vérifié statiquement | Une règle `prefers-reduced-motion` est présente dans les styles. Cela ne prouve pas que chaque mouvement est approprié. |
| J16 | Vérifié statiquement | La page ne bloque pas le zoom navigateur avec `user-scalable=no`. |
| E01 | Marqueurs présents seulement | Le scanner repère des indices de 6 états (sur 5 attendus) dans le code. Ce comptage lexical ne démontre pas que les états fonctionnent. |
| C01 | À corriger / hors composant Journal | Le scan de la feuille CSS complète détecte encore des tailles 10,5, 11 et 11,5 px ailleurs dans `src/index.css` (par ex. `.bottom-nav-inner`, `.display-sub`, `.display-section`, `.notion-tag`). Les libellés spécifiques ajoutés à l’éditeur Journal ont été relevés à 12 px ou plus; le style global reste à traiter dans un chantier transversal. |
| L01 | Signal informatif | Des valeurs hexadécimales existent hors des jetons globaux. Le résultat inclut notamment des couleurs de palette de décorations et des couleurs de thème; le scan ne détermine pas leur contraste ni leur pertinence à l’écran. |

Les tests dédiés de l’expérience Journal vérifient aussi par interaction la recherche dans le contenu d’une entrée, l’insertion d’un bloc d’habitudes, l’édition du nom de l’habitude et le basculement accessible d’un jour.

## 2. À vérifier à l’écran

| Règle / sujet | Vérification à faire | État |
|---|---|---|
| C01 / L01 | Mesurer le contraste réel des textes, états sélectionnés et couleurs de décorations en thèmes clair et sombre. | À faire sur navigateur/appareil |
| D02 / J15 | Mesurer les cibles tactiles, contrôler le rendu à 320 px et jusqu’à 1920 px, et repérer tout défilement horizontal. | À faire sur appareil |
| H01 / H04 / H05 / H06 | Parcourir toute la page au clavier, vérifier l’ordre et la visibilité du focus, puis tester lecteur d’écran et zoom 200 %. | À faire |
| E01 | Ouvrir les états vide, recherche sans résultat, contenu chargé, erreur et confirmation dans les parcours concernés; le marqueur statique ne vaut pas test. | À faire |
| Responsive / thèmes | Parcourir les carnets et pages sur petit écran, grand écran, thèmes clair et sombre, et avec texte agrandi. | À faire manuellement |
| Persistance / export | Vérifier dans le navigateur que chaque type de bloc, décor, habitude et image persiste correctement et que l’export Markdown reste lisible. | Tests fonctionnels partiels; contrôle manuel à faire |

## 3. Non fait / à décider

| Sujet | Emplacement | Suite proposée | État |
|---|---|---|---|
| Tailles typographiques globales sous 12 px | `src/index.css` — classes globales listées dans la section 1 | Décider si le minimum 12 px devient une règle générale, puis auditer et ajuster les écrans hors Journal. | Hors périmètre de cette modification |
| Contraste mesuré et validation avec technologies d’assistance | Thèmes et composants Journal | Faire une passe visuelle avec mesures, clavier et lecteur d’écran. | Non vérifié |
| Sécurité/confidentialité du contenu synchronisé | Synchronisation cloud | Ne pas promettre de chiffrement de bout en bout sans preuve; confirmer séparément l’architecture et les réglages proposés à l’utilisateur. | Non décidé ici |
| Couverture exhaustive des 57 règles | Expérience Journal et règles Web | Effectuer la revue manuelle restante; un scan statique propre n’est pas une certification UX/UI. | Incomplète |

## 4. Phrase à joindre au livrable

> « Voici ce qui est vérifié, ce qui reste à vérifier à l’écran et ce qui n’a pas été fait ou décidé. »
