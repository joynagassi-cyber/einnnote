# Typographie et hiérarchie — Outline / Cornell

- Corps par défaut : **Inter 14 px**, interligne 1,57. Le réglage de taille reste
  disponible entre 14 et 22 px ; les titres portent la hiérarchie, pas un corps
  uniformément agrandi.
- La migration v4 remplace uniquement l’ancien couple de valeurs par défaut
  (Literata 17 px) par Inter 14 px. Un choix différent de police ou de taille
  déjà enregistré est conservé.
- `h1` marque les sections majeures avec un contraste et un filet discret ;
  `h2` et `h3` baissent progressivement en taille et en poids. Les listes ont
  une indentation et des marqueurs nets, et les citations un retrait calme.
  Ces règles s’appliquent aux 6 modèles Outline et aux 6 modèles Cornell déjà
  existants, sans réécrire leur contenu.
- La galerie reprend ces niveaux dans chaque vignette : titres principaux,
  secondaires, lignes, puces, citations et marques de rappel sont distingués.
- Les icônes Lucide du compositeur, de la barre d’édition et des propriétés de
  note utilisent la couleur d’encre du thème et un trait uniforme de 1,8 px ;
  l’accent reste réservé à l’état de sélection du contrôle.

Contrats automatisés : `src/test/editor-typography.test.tsx`.
