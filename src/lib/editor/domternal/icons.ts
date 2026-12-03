import type { ComponentType } from "react";
import {
  BookOpen,
  BookmarkSimple,
  Brain,
  CalendarBlank,
  CheckCircle,
  Clock,
  Code,
  Compass,
  Eye,
  Fire,
  Flag,
  FolderSimple,
  Globe,
  GraduationCap,
  Heart,
  Info,
  Key,
  Lightbulb,
  Lightning,
  LinkSimple,
  ListChecks,
  Lock,
  MagnifyingGlass,
  PencilSimple,
  PuzzlePiece,
  Question,
  Quotes,
  Rocket,
  Sparkle,
  Star,
  Target,
  Warning,
} from "@phosphor-icons/react";

export interface EinnoteIconDef {
  name: string;
  label: string;
  keywords: string[];
  component: ComponentType<{ size?: number; weight?: "regular" | "duotone" | "fill" | "bold"; className?: string }>;
}

export const EINNOTE_ICONS: EinnoteIconDef[] = [
  { name: "lightbulb", label: "Idée / Astuce", keywords: ["idee", "astuce", "ampoule", "tip"], component: Lightbulb },
  { name: "info", label: "Information", keywords: ["info", "information", "note"], component: Info },
  { name: "warning", label: "Attention", keywords: ["attention", "alerte", "warning"], component: Warning },
  { name: "star", label: "Essentiel", keywords: ["etoile", "star", "favori", "important"], component: Star },
  { name: "sparkle", label: "Point clé", keywords: ["etincelle", "cle", "sparkle"], component: Sparkle },
  { name: "bookmark", label: "À retenir", keywords: ["signet", "marque-page", "bookmark"], component: BookmarkSimple },
  { name: "check-circle", label: "Validé", keywords: ["valide", "fait", "check", "ok"], component: CheckCircle },
  { name: "question", label: "Question", keywords: ["question", "doute", "cornell"], component: Question },
  { name: "quotes", label: "Citation", keywords: ["citation", "quote", "extrait"], component: Quotes },
  { name: "book-open", label: "Lecture / Source", keywords: ["livre", "lecture", "source"], component: BookOpen },
  { name: "brain", label: "Concept / Mémoire", keywords: ["cerveau", "memoire", "concept"], component: Brain },
  { name: "graduation-cap", label: "Cours / Leçon", keywords: ["cours", "etude", "diplome"], component: GraduationCap },
  { name: "target", label: "Objectif", keywords: ["cible", "objectif", "but"], component: Target },
  { name: "flag", label: "Étape / Repère", keywords: ["drapeau", "etape", "repere"], component: Flag },
  { name: "compass", label: "Méthode / Direction", keywords: ["boussole", "methode", "guide"], component: Compass },
  { name: "lightning", label: "Rapide / Impact", keywords: ["eclair", "rapide", "energie"], component: Lightning },
  { name: "fire", label: "Priorité / Chaud", keywords: ["feu", "priorite", "urgent"], component: Fire },
  { name: "rocket", label: "Lancement / Projet", keywords: ["fusee", "projet", "lancement"], component: Rocket },
  { name: "code", label: "Code / Technique", keywords: ["code", "dev", "technique"], component: Code },
  { name: "puzzle-piece", label: "Synthèse / Lien", keywords: ["puzzle", "synthese", "piece"], component: PuzzlePiece },
  { name: "list-checks", label: "Checklist", keywords: ["liste", "taches", "check"], component: ListChecks },
  { name: "magnifying-glass", label: "Analyse / Recherche", keywords: ["loupe", "recherche", "analyse"], component: MagnifyingGlass },
  { name: "pencil", label: "Rédaction / Brouillon", keywords: ["crayon", "ecrire", "brouillon"], component: PencilSimple },
  { name: "link", label: "Référence / Lien", keywords: ["lien", "reference", "url"], component: LinkSimple },
  { name: "calendar", label: "Date / Échéance", keywords: ["calendrier", "date", "planning"], component: CalendarBlank },
  { name: "clock", label: "Durée / Rappel", keywords: ["horloge", "temps", "duree"], component: Clock },
  { name: "folder", label: "Dossier / Archive", keywords: ["dossier", "archive", "projet"], component: FolderSimple },
  { name: "key", label: "Clé / Définition", keywords: ["cle", "definition", "solution"], component: Key },
  { name: "lock", label: "Privé / Verrou", keywords: ["cadenas", "prive", "secret"], component: Lock },
  { name: "eye", label: "Observation", keywords: ["oeil", "observation", "voir"], component: Eye },
  { name: "globe", label: "Contexte / Monde", keywords: ["globe", "monde", "web"], component: Globe },
  { name: "heart", label: "Coup de cœur", keywords: ["coeur", "aime", "favori"], component: Heart },
];

export const EINNOTE_ICON_MAP = new Map(EINNOTE_ICONS.map((icon) => [icon.name, icon]));

export function getEinnoteIcon(name?: string | null): EinnoteIconDef {
  return (name ? EINNOTE_ICON_MAP.get(name) : undefined) ?? EINNOTE_ICONS[0];
}
