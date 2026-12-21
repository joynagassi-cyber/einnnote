import { BookOpen, Brain, CloudOff, Sparkles } from "lucide-react";
import { useLocation } from "react-router-dom";
import { Sheet } from "@/components/Layout";
import { BrandLogo } from "@/components/BrandLogo";
import { useAppStore } from "@/stores/useAppStore";

/** Premier lancement non bloquant : aperçu des trois gestes qui font Einnote. */
export function Onboarding() {
  const onboarded = useAppStore((s) => s.settings.onboarded);
  const complete = useAppStore((s) => s.completeOnboarding);
  const { pathname } = useLocation();

  return (
    <Sheet
      open={!onboarded && pathname === "/"}
      onClose={complete}
      title="Vos notes peuvent aller plus loin"
      subtitle="Un carnet personnel pour noter, relier et retenir — à votre rythme."
      size="wide"
      footer={
        <button type="button" className="onboarding-primary" onClick={complete}>
          Découvrir mon carnet <span aria-hidden="true">→</span>
        </button>
      }
    >
      <div className="onboarding-intro">
        <BrandLogo className="onboarding-logo" />
        <div>
          <p className="onboarding-eyebrow">BIENVENUE DANS EINNOTE</p>
          <h2>Une idée notée. Une idée qui reste.</h2>
          <p>Vos notes deviennent un espace de réflexion vivant, qui vous aide aussi à apprendre.</p>
        </div>
      </div>
      <div className="onboarding-illustration" aria-hidden="true">
        <svg viewBox="0 0 520 190" role="presentation" focusable="false">
          <path className="onboarding-orbit" d="M88 126 C160 20 360 20 432 126" />
          <path className="onboarding-dash" d="M126 118 C184 58 336 58 394 118" />
          <g className="onboarding-note" transform="translate(55 69)">
            <rect width="104" height="76" rx="12" />
            <path d="M19 23h52M19 37h66M19 51h39" />
            <circle cx="81" cy="53" r="4" />
          </g>
          <g className="onboarding-link" transform="translate(209 36)">
            <circle cx="51" cy="51" r="46" />
            <path d="M38 50l9 9 19-21" />
            <circle className="onboarding-spark" cx="87" cy="12" r="6" />
          </g>
          <g className="onboarding-card" transform="translate(360 69)">
            <rect width="104" height="76" rx="12" />
            <path d="M19 25h65M19 39h52" />
            <path d="M67 57l8 8 14-17" />
          </g>
        </svg>
      </div>
      <div className="onboarding-benefits">
        <article>
          <span className="onboarding-benefit-icon"><BookOpen size={18} aria-hidden /></span>
          <div><h3>Écrivez librement</h3><p>Notes, journaux et espaces pour donner une place à chaque idée.</p></div>
        </article>
        <article>
          <span className="onboarding-benefit-icon"><Sparkles size={18} aria-hidden /></span>
          <div><h3>Faites des liens</h3><p>Reliez vos pensées, esquissez des cartes et construisez votre savoir.</p></div>
        </article>
        <article>
          <span className="onboarding-benefit-icon"><Brain size={18} aria-hidden /></span>
          <div><h3>Retenez l’essentiel</h3><p>Transformez vos notes en cartes et révisez avec des rappels espacés.</p></div>
        </article>
      </div>
      <p className="onboarding-privacy"><CloudOff size={15} aria-hidden /> Vos notes restent sur cet appareil. La synchronisation est facultative.</p>
    </Sheet>
  );
}
