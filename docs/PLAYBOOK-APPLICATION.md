# Application du playbook UX/UI

Ce document consigne le passage demandé sur les écrans Einnote, en s’appuyant sur les principes du *UX/UI Playbook* et sur le système de design existant (`DESIGN.md`, `docs/DESIGN.md`). Le playbook sert de grille de décision ; il ne remplace pas les règles métier propres aux éditeurs, aux cartes et aux révisions.

## Règles communes appliquées à toutes les routes

- **Repérage et retour de navigation :** un seul landmark principal par écran, une cible clavier « Passer au contenu principal », focus placé dans le contenu après navigation et titre d’onglet dérivé du titre de l’écran. Pour l’éditeur, le titre de la note sert de titre de page.
- **Cohérence visuelle :** les écrans continuent d’utiliser les jetons, l’échelle typographique, les espacements, les rayons et les états de focus du design system Einnote. Le thème « papier calme » est conservé ; aucune palette parallèle n’a été introduite.
- **Responsive et saisie :** les gabarits téléphone/tablette/bureau et les cibles tactiles de 44 px restent la base. Les éditeurs gardent leurs commandes contextuelles et leurs adaptations propres au canvas.
- **États :** les vues de collections emploient leurs états vides existants (`EmptyState` ou équivalent) et chaque route est protégée contre un plantage par une frontière d’erreur. Les écrans locaux n’ajoutent pas de faux chargement réseau ; les réglages cloud conservent leur état d’indisponibilité explicite. Les parcours de succès/erreur propres à chaque formulaire doivent encore être vérifiés écran par écran.
- **Données de démonstration :** aucune fixture existante n’a été supprimée. Les fixtures restent des données de test/aperçu, séparées des comptes réels ; seuls des exemples cohérents et additifs ont été ajoutés pour rendre les graphes et les graphiques interprétables.

## Inventaire des écrans couverts

Le shell et les règles communes s’appliquent à chaque route ; les vues spécialisées conservent leur structure adaptée à leur tâche.

| Écran(s) / route(s) | Objectif principal | Point de contrôle du playbook |
| --- | --- | --- |
| Notes `/` | retrouver et créer une note | recherche, action principale et contenu vide sans faux exemples de compte |
| Choix de méthode `/new` | choisir le format d’une nouvelle note | choix décrits par leur résultat, pas par une décoration seule |
| Note `/note/:id` | écrire et organiser une note | titre de page, sauvegarde, questions liées, lecture/édition et export |
| Carte mentale `/mindmap/:id` | développer une idée en branches | titres accessibles, disposition, commandes nommées et données de carte d’exemple étendues |
| Révision `/review`, `/review/session`, `/settings/review` | réviser et régler la répétition espacée | actions explicites, progression et états terminé/vide |
| Calendrier `/calendar` | repérer les événements et échéances | dates lisibles et groupes temporels |
| Statistiques `/stats` | comprendre activité et rétention | graphiques accompagnés d’un résumé textuel ; historique d’exemple étoffé sur huit semaines |
| Espaces `/spaces`, `/spaces/:id` | parcourir les projets | hiérarchie projet → notes/vaults et états sans contenu |
| Graphe de projet `/spaces/:id/graph` | voir les liens entre vaults | liens calculés depuis des références réelles ; exemple quantique connecté ajouté |
| Vault `/vault/:id`, fiches `/vault/:id/fiches`, formulaire `/vault/:id/new` | gérer les fiches Zettelkasten | codes et références existants conservés ; exemples denses ajoutés dans les vaults liés |
| Graphe de fiches `/vault/:id/graph` | explorer le réseau d’un vault | graphe focalisé et complet selon l’écran, légende et commandes accessibles |
| Journaux `/journals`, `/journals/:id` | écrire dans un journal | formulaires et commandes contextualisés, contenu long |
| Apprendre `/learn`, `/learn/:lessonId` | consulter une leçon | navigation claire entre catalogue et contenu |
| Réglages `/settings` et sous-routes | configurer l’application | formulaires étiquetés, état actif visible et catégories cohérentes |
| Aperçu `/preview` | vérifier une présentation | landmark, accès clavier et contenu séparé du mobilier de navigation |
| Route inconnue `*` | retrouver une destination valide | message d’erreur et sortie vers une route existante |

## Exemples de graphe ajoutés, sans remplacer les précédents

- La carte mentale « Système nerveux » conserve ses sept nœuds et six relations ; cinq branches concrètes supplémentaires la portent à douze nœuds reliés par onze arêtes sans la transformer en carte artificiellement complète.
- Les deux vaults de mécanique quantique conservent le réseau existant d’économie et reçoivent chacun deux fiches. Leurs renvois réciproques donnent au graphe de projet deux nœuds reliés, tandis que l’exemple économique continue de tester le cas d’un vault isolé.
- L’historique de démonstration ajoute huit semaines de révisions fictives, avec jours actifs et jours sans révision, afin de tester des graphiques non plats, la rétention, le rythme et la régularité.
- Ces ajouts vivent dans `src/test/fixtures.ts`, utilisés explicitement par les tests. **Ils ne sont jamais injectés dans les données d’un nouveau compte.**

## Vérification et limites

- Tests automatisés ajoutés : accès au landmark et au lien d’évitement, titre/focus au changement de route, présence d’un historique non vide, densité et connexions des graphes de démonstration. Validation finale : TypeScript réussi, lint sans erreur (2 avertissements préexistants), **79 fichiers / 804 tests réussis**, build de production réussi.
- La suite vérifie également les contrastes et comportements de focus/réduction du mouvement déjà définis par le design system ; elle ne remplace pas une mesure manuelle exhaustive de chaque combinaison de thème, taille d’écran, lecteur d’écran et navigateur.
- Reste une validation visuelle manuelle, écran par écran, sur mobile/tablette/bureau : gestes tactiles des éditeurs/canvases, parcours de succès/erreur des formulaires, cas hors ligne et contraste de toutes les couleurs personnalisées. Aucun résultat de certification WCAG ni de vérification complète sur navigateurs/lecteurs d’écran n’est revendiqué ici.
