import type { ComponentType } from "react";
import {
  BookOpen,
  Brain,
  ListTree,
  Pencil,
  Puzzle,
} from "lucide-react";
import type { Method } from "@/types";

export type AppIcon = ComponentType<{
  size?: number | string;
  strokeWidth?: number;
  className?: string;
  "aria-hidden"?: boolean;
}>;

export interface MethodMeta {
  id: Method;
  label: string;
  tagline: string;
  effort: 1 | 2 | 3 | 4;
  effortLabel: string;
  icon: AppIcon;
  recommended?: string;
}

export const METHODS: Record<Method, MethodMeta> = {
  outline: {
    id: "outline",
    label: "Outline",
    tagline: "Documentation structurée",
    effort: 1,
    effortLabel: "Effort faible",
    icon: ListTree,
  },
  cornell: {
    id: "cornell",
    label: "Cornell",
    tagline: "Conférences et manuels denses",
    effort: 2,
    effortLabel: "Effort moyen",
    icon: BookOpen,
    recommended: "Conseillé pour un cours",
  },
  mindmap: {
    id: "mindmap",
    label: "Carte mentale",
    tagline: "Brainstorming et systèmes complexes",
    effort: 3,
    effortLabel: "Effort élevé",
    icon: Brain,
  },
  zettelkasten: {
    id: "zettelkasten",
    label: "Zettelkasten",
    tagline: "Thèse et recherche à long terme",
    effort: 4,
    effortLabel: "Effort très élevé",
    icon: Puzzle,
  },
  whiteboard: {
    id: "whiteboard",
    label: "Tableau blanc",
    tagline: "Texte et planche, sur la même feuille",
    effort: 3,
    effortLabel: "Effort élevé",
    icon: Pencil,
    recommended: "Quand la pensée passe du texte au schéma",
  },
};

export const METHOD_ORDER: Method[] = [
  "outline",
  "cornell",
  "mindmap",
  "whiteboard",
  "zettelkasten",
];

export const EFFORT_DOTS = (effort: number) =>
  [0, 1, 2, 3].map((i) => i < effort);

export function methodLabel(method: Method): string {
  return METHODS[method].label;
}
