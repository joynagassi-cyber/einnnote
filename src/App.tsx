import { Suspense, useEffect, type ReactNode } from "react";
import { lazyPage } from "@/lib/lazyPage";
import { registerRouteLoaders } from "@/lib/prefetchRoutes";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Fab } from "@/components/Fab";
import { CloudBridge } from "@/components/CloudBridge";
import { ThemeSync, ToastHost } from "@/components/Layout";
import { AppShell } from "@/components/DesktopRail";
import Library from "@/pages/Library";
const ChooseMethod = lazyPage("ChooseMethod", () => import("@/pages/ChooseMethod"));
const Editor = lazyPage("Editor", () => import("@/pages/Editor"));
const Review = lazyPage("Review", () => import("@/pages/Review"));
const ReviewSession = lazyPage("ReviewSession", () => import("@/pages/ReviewSession"));
const ReviewSettingsPage = lazyPage("ReviewSettings", () => import("@/pages/ReviewSettings"));
const CloudSettingsPage = lazyPage("CloudSettings", () => import("@/pages/CloudSettings"));
const CardStudio = lazyPage("CardStudio", () => import("@/pages/CardStudio"));
const NavSettingsPage = lazyPage("NavSettings", () => import("@/pages/NavSettings"));
const MindMap = lazyPage("MindMap", () => import("@/pages/MindMap"));
const Zettelkasten = lazyPage("Zettelkasten", () => import("@/pages/Zettelkasten"));
const ZettelForm = lazyPage("ZettelForm", () => import("@/pages/ZettelForm"));
const ZettelGraph = lazyPage("ZettelGraph", () => import("@/pages/ZettelGraph"));
const Learn = lazyPage("Learn", () => import("@/pages/Learn"));
const LessonPlayer = lazyPage("LessonPlayer", () => import("@/pages/LessonPlayer"));
const Settings = lazyPage("Settings", () => import("@/pages/Settings"));
const Appearance = lazyPage("Appearance", () => import("@/pages/Appearance"));
const Personalization = lazyPage("Personalization", () => import("@/pages/Personalization"));
const Preview = lazyPage("Preview", () => import("@/pages/Preview"));
const Spaces = lazyPage("Spaces", () => import("@/pages/Spaces"));
const Journals = lazyPage("Journals", () => import("@/pages/Journals"));
const CalendarPage = lazyPage("Calendar", () => import("@/pages/Calendar"));
const Stats = lazyPage("Stats", () => import("@/pages/Stats"));
const ProjectSpace = lazyPage("ProjectSpace", () => import("@/pages/ProjectSpace"));
const VaultSpace = lazyPage("VaultSpace", () => import("@/pages/VaultSpace"));
const ProjectGraph = lazyPage("ProjectGraph", () => import("@/pages/ProjectGraph"));
const DataBackup = lazyPage("DataBackup", () => import("@/pages/DataBackup"));
const Trash = lazyPage("Trash", () => import("@/pages/Trash"));
const About = lazyPage("About", () => import("@/pages/About"));
const NotFound = lazyPage("NotFound", () => import("@/pages/NotFound"));

/**
 * Ce qui s’affiche pendant qu’un écran se charge.
 *
 * Les pages sont découpées à la demande : ouvrir la révision ne télécharge
 * plus l’éditeur, la carte mentale ni les graphiques. Le repli reprend la
 * place et la couleur du contenu pour que rien ne saute quand il cède.
 */
function RouteFallback() {
  return (
    <div className="route-fallback" role="status" aria-live="polite">
      <span className="sr-only">Chargement de l’écran…</span>
      <i aria-hidden />
      <i aria-hidden />
      <i aria-hidden />
    </div>
  );
}

/**
 * Carte route → chargeur, pour le préchargement au survol.
 *
 * L’ordre n’importe pas : `prefetchRoute` retient la correspondance la plus
 * longue, donc `/spaces/:id/graph` l’emporte sur `/spaces`. Les clés sont des
 * **préfixes** de chemin, pas des motifs de routeur.
 */
registerRouteLoaders({
  "/": () => import("@/pages/Library"),
  "/new": () => import("@/pages/ChooseMethod"),
  "/review": () => import("@/pages/Review"),
  "/review/session": () => import("@/pages/ReviewSession"),
  "/review/settings": () => import("@/pages/ReviewSettings"),
  "/calendar": () => import("@/pages/Calendar"),
  "/stats": () => import("@/pages/Stats"),
  "/spaces": () => import("@/pages/Spaces"),
  "/spaces/:id/graph": () => import("@/pages/ProjectGraph"),
  "/journals": () => import("@/pages/Journals"),
  "/note": () => import("@/pages/Editor"),
  "/mindmap": () => import("@/pages/MindMap"),
  "/vault": () => import("@/pages/VaultSpace"),
  "/settings": () => import("@/pages/Settings"),
  "/settings/appearance": () => import("@/pages/Appearance"),
  "/settings/personalization": () => import("@/pages/Personalization"),
  "/settings/cloud": () => import("@/pages/CloudSettings"),
  "/settings/navigation": () => import("@/pages/NavSettings"),
  "/learn": () => import("@/pages/Learn"),
  "/cards": () => import("@/pages/CardStudio"),
  "/preview": () => import("@/pages/Preview"),
  "/data": () => import("@/pages/DataBackup"),
  "/trash": () => import("@/pages/Trash"),
  "/about": () => import("@/pages/About"),
});

const App = () => (
  <>
    <BrowserRouter>
      <ThemeSync />
      <CloudBridge />
      <ToastHost />
      <RouteAccessibility />
      <Shell>
        <RouteGuard>
        <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<Library />} />
          <Route path="/review" element={<Review />} />
          <Route path="/review/session" element={<ReviewSession />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/stats" element={<Stats />} />
          <Route path="/spaces" element={<Spaces />} />
          <Route path="/journals" element={<Journals />} />
          <Route path="/journals/:id" element={<Journals />} />
          <Route path="/spaces/:id" element={<ProjectSpace />} />
          <Route path="/spaces/:id/graph" element={<ProjectGraph />} />
          <Route path="/new" element={<ChooseMethod />} />
          <Route path="/note/:id" element={<Editor />} />
          <Route path="/mindmap/:id" element={<MindMap />} />
          {/* Un vault = une catégorie : les notes d’abord, les fiches à part. */}
          <Route path="/vault/:id" element={<VaultSpace />} />
          <Route path="/vault/:id/fiches" element={<Zettelkasten />} />
          <Route path="/vault/:id/new" element={<ZettelForm />} />
          <Route path="/vault/:id/graph" element={<ZettelGraph />} />
          <Route path="/learn" element={<Learn />} />
          <Route path="/learn/:lessonId" element={<LessonPlayer />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/settings/appearance" element={<Appearance />} />
          <Route
            path="/settings/personalization"
            element={<Personalization />}
          />
          <Route path="/settings/data" element={<DataBackup />} />
          <Route path="/settings/progress" element={<Navigate to="/stats" replace />} />
          <Route path="/settings/review" element={<ReviewSettingsPage />} />
          <Route path="/settings/cloud" element={<CloudSettingsPage />} />
          <Route path="/settings/cards" element={<CardStudio />} />
          <Route path="/settings/navigation" element={<NavSettingsPage />} />
          <Route path="/settings/trash" element={<Trash />} />
          {/* Raccourcis directs proposés dans les navigations configurables. */}
          <Route path="/cards" element={<CardStudio />} />
          <Route path="/data" element={<DataBackup />} />
          <Route path="/trash" element={<Trash />} />
          <Route path="/settings/about" element={<About />} />
          {/* Anciennes adresses : conservées pour ne pas casser un lien */}
          <Route path="/library" element={<Navigate to="/" replace />} />
          {/* « Projets », « Vaults » et leur détail ont fusionné dans
              « Espaces » : une seule hiérarchie, une seule adresse. */}
          <Route path="/projects" element={<Navigate to="/spaces" replace />} />
          <Route path="/vaults" element={<Navigate to="/spaces" replace />} />
          <Route path="/projects/:id" element={<LegacyProjectRedirect />} />
          <Route path="/projects/:id/graph" element={<LegacyProjectGraphRedirect />} />
          <Route path="/editor/:id" element={<LegacyEditorRedirect />} />
          <Route path="/zettel/:id" element={<LegacyZettelRedirect />} />
          <Route path="/zettel/:id/graph" element={<LegacyGraphRedirect />} />
          {/* Aperçu côte à côte mobile + bureau, plein écran */}
          <Route path="/preview" element={<Preview />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
        </RouteGuard>
      </Shell>
      {/* Le bouton de création flotte au-dessus de la coquille : une seule
          instance pour toute l’application, un seul emplacement, des actions
          qui changent avec la page (voir `src/lib/fab.ts`). */}
      <Fab />
    </BrowserRouter>
  </>
);

/**
 * Le playbook exige un retour explicite au changement d’écran : le titre de
 * l’onglet suit le H1 et le focus clavier/screen reader entre dans le contenu.
 */
function RouteAccessibility() {
  const { pathname } = useLocation();

  useEffect(() => {
    const main = document.getElementById("main-content");
    const heading = main?.querySelector("h1")?.textContent?.replace(/\s+/g, " ").trim();
    const titleInput = main?.querySelector<HTMLInputElement>('input[aria-label="Titre de la note"]');
    const title = heading || titleInput?.value;
    document.title = title ? `${title} · Einnote` : "Einnote — des notes qui font apprendre";
    main?.focus({ preventScroll: true });
  }, [pathname]);

  return null;
}

/** L’aperçu s’affiche sans rail : il montre l’application, pas le cadre. */
function Shell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  if (pathname.startsWith("/preview")) {
    return (
      <>
        <a className="skip-link" href="#main-content">
          Passer au contenu principal
        </a>
        <main id="main-content" className="preview-main" tabIndex={-1} aria-label="Contenu principal">
          {children}
        </main>
      </>
    );
  }
  return <AppShell>{children}</AppShell>;
}

/**
 * Un écran qui plante ne doit pas tout emporter. La clé sur le chemin
 * remet la frontière à zéro dès qu’on navigue : l’erreur reste locale.
 */
function RouteGuard({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <ErrorBoundary key={pathname} route={pathname}>
      {children}
    </ErrorBoundary>
  );
}

function LegacyProjectRedirect() {
  const parts = window.location.pathname.split("/");
  return <Navigate to={`/spaces/${parts[2] ?? ""}`} replace />;
}
function LegacyProjectGraphRedirect() {
  const parts = window.location.pathname.split("/");
  return <Navigate to={`/spaces/${parts[2] ?? ""}/graph`} replace />;
}
function LegacyEditorRedirect() {
  const id = window.location.pathname.split("/").pop() ?? "";
  return <Navigate to={`/note/${id}`} replace />;
}
function LegacyZettelRedirect() {
  const id = window.location.pathname.split("/").pop() ?? "";
  return <Navigate to={`/vault/${id}/fiches`} replace />;
}
function LegacyGraphRedirect() {
  const parts = window.location.pathname.split("/");
  const id = parts[2] ?? "";
  return <Navigate to={`/vault/${id}/graph`} replace />;
}

export default App;
