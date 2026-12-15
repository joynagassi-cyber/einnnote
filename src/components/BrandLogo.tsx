import { cn } from "@/lib/utils";

/** Véritable marque Einnote : l’icône d’application fournie dans les assets PWA. */
export function BrandLogo({ className }: { className?: string }) {
  return (
    <img
      src="/icons/icon-192.png"
      alt=""
      aria-hidden="true"
      className={cn("brand-logo", className)}
      width={192}
      height={192}
      draggable={false}
    />
  );
}
