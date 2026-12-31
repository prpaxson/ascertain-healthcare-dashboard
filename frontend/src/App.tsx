import { Activity, Database, LayoutGrid, Plus, Users } from "lucide-react";
import { lazy, Suspense, useEffect, useRef } from "react";
import {
  Link,
  NavLink,
  Outlet,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { Overview } from "./Overview";
import { ThemeToggle } from "./ThemeToggle";
import { Loading, NotFound } from "./ui";

// Keep the overview eager and load the heavier chart and directory screens on navigation.
const Directory = lazy(() =>
  import("./Directory").then((module) => ({ default: module.Directory })),
);
const Chart = lazy(() =>
  import("./Chart").then((module) => ({ default: module.Chart })),
);
const ChartForm = lazy(() =>
  import("./ChartForm").then((module) => ({ default: module.ChartForm })),
);

function Shell() {
  const location = useLocation();
  const isHome = location.pathname === "/";
  const content = useRef<HTMLElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    content.current?.focus({ preventScroll: true });
  }, [location.pathname]);

  return (
    <div className="shell">
      <a className="skip" href="#content">
        Skip to content
      </a>
      <aside className="rail">
        <Link className="brand" to="/" aria-label="Clinical Workspace home">
          <span className="mark">
            <Activity size={22} strokeWidth={2.4} aria-hidden="true" />
          </span>
          <span>
            Clinical<span className="brand-second"> Workspace</span>
          </span>
        </Link>
        <nav className="rail-nav" aria-label="Workspace">
          <p>Workspace</p>
          <NavLink to="/" end>
            <LayoutGrid size={18} /> Overview
          </NavLink>
          <NavLink to="/patients">
            <Users size={18} /> Patients
          </NavLink>
        </nav>
        <div className="demo-label">
          <Database size={17} aria-hidden="true" />
          <div>
            <strong>Demo workspace</strong>
            <span>Synthetic records</span>
          </div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <span className="mobile-demo">Synthetic records</span>
          <nav aria-label="Breadcrumb">
            <Link to="/">Workspace</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{isHome ? "Overview" : "Patients"}</span>
          </nav>
          <div className="topbar-actions">
            <ThemeToggle />
            <Link to="/patients/new" className="button primary">
              <Plus size={18} /> New patient
            </Link>
          </div>
        </header>
        <main id="content" tabIndex={-1} ref={content}>
          <Suspense
            fallback={
              <div className="page">
                <Loading label="Loading view" />
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}

export function App() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<Overview />} />
        <Route path="patients" element={<Directory />} />
        <Route path="patients/new" element={<ChartForm />} />
        <Route path="patients/:id" element={<Chart />} />
        <Route path="patients/:id/edit" element={<ChartForm />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
