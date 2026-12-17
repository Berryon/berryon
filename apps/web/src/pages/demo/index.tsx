import { ArrowRightIcon, FilmStripIcon, PenNibIcon } from "@phosphor-icons/react";
import { lazy, Suspense } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router";
import { ROUTES } from "@/lib/routes";
import { demoCopy } from "./copy";
import "./demo.css";

const Design = lazy(() => import("./design"));
const Video = lazy(() => import("./video"));

export default function Playground() {
  const { i18n } = useTranslation();
  const zh = i18n.language.startsWith("zh");
  const copy = demoCopy(zh);
  const video = useLocation().pathname.replace(/\/$/, "").toLowerCase() === "/demo/video";
  const Page = video ? Video : Design;
  return (
    <main className="demo-shell">
      <title>{copy.pageTitle} · Berryon</title>
      <header className="demo-header">
        <div className="demo-brand">
          <span aria-hidden="true" /> Berryon <small>{copy.badge}</small>
        </div>
        <nav aria-label={copy.canvas}>
          <Link to="/demo/design" aria-current={!video ? "page" : undefined}>
            <PenNibIcon />
            {copy.design}
          </Link>
          <Link to="/demo/video" aria-current={video ? "page" : undefined}>
            <FilmStripIcon />
            {copy.video}
          </Link>
        </nav>
        <Link reloadDocument className="demo-signin" to={ROUTES.LOGIN}>
          {copy.signIn}
          <ArrowRightIcon />
        </Link>
      </header>
      <Suspense fallback={<p className="demo-loading">{copy.loading}</p>}>
        <Page zh={zh} />
      </Suspense>
    </main>
  );
}
