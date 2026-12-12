import { useCallback } from "react";
import { useNavigate, type NavigateOptions, type To } from "react-router-dom";
import { withViewTransition } from "@/lib/viewTransition";

/**
 * `useNavigate` qui fond d’un écran à l’autre quand la plateforme le permet.
 *
 * `react-router-dom@6.30` déclare l’option `viewTransition` mais ne
 * l’exécute pas encore : on l’applique nous-mêmes, ce qui garde le jour où la
 * bibliothèque la prendra en charge sans rien changer aux appelants.
 *
 * Le repli est intégral : sans l’API (ou avec `prefers-reduced-motion`), la
 * navigation est exactement celle d’avant.
 */
export function useViewNavigate(): (
  to: To | number,
  options?: NavigateOptions,
) => void {
  const navigate = useNavigate();

  return useCallback(
    (to: To | number, options?: NavigateOptions) => {
      withViewTransition(() => {
        const { viewTransition: _ignored, ...rest } = options ?? {};
        /* `react-router` distingue les deux formes à l’exécution ; ses types
           de `NavigateOptions` ne couvrent que la première. */
        navigate(to as To, rest);
      });
    },
    [navigate],
  );
}
