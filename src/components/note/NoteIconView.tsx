import type { Method, NoteIcon } from "@/types";
import { METHODS } from "@/lib/methods";
import { EINNOTE_ICON_MAP } from "@/lib/editor/domternal/icons";
import { cn } from "@/lib/utils";

/**
 * Rendu partagé d’une icône de note (emoji, icône Lucide ou image locale),
 * avec repli sur l’icône de la méthode lorsque la note n’a pas d’icône propre.
 */
export function NoteIconView({
  icon,
  method,
  size = 16,
  strokeWidth,
  className,
  fallbackClassName,
}: {
  icon?: NoteIcon;
  method?: Method;
  size?: number;
  strokeWidth?: number;
  className?: string;
  fallbackClassName?: string;
}) {
  const effectiveStroke = strokeWidth ?? (size >= 40 ? 1.4 : 1.75);

  if (icon?.kind === "emoji") {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex shrink-0 items-center justify-center leading-none select-none",
          className,
        )}
        style={{ width: size, height: size, fontSize: Math.round(size * 0.88) }}
      >
        {icon.value}
      </span>
    );
  }

  if (icon?.kind === "lucide" || icon?.kind === "phosphor") {
    const def = EINNOTE_ICON_MAP.get(icon.value);
    if (def) {
      const IconComp = def.component;
      return (
        <IconComp
          size={size}
          strokeWidth={effectiveStroke}
          className={cn("shrink-0", !icon.color && "text-ink", className)}
          style={icon.color ? { color: icon.color } : undefined}
          aria-hidden
        />
      );
    }
  }

  if (icon?.kind === "image" && icon.value) {
    return (
      <img
        src={icon.value}
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        className={cn("shrink-0 rounded-[4px] object-cover", className)}
        style={{ width: size, height: size }}
      />
    );
  }

  if (method) {
    const MethodIcon = METHODS[method].icon;
    return (
      <MethodIcon
        size={size}
        strokeWidth={effectiveStroke}
        aria-hidden
        className={cn("shrink-0 text-muted", fallbackClassName)}
      />
    );
  }

  return null;
}
