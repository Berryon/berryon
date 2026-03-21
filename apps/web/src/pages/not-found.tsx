import { Button } from "@/components/ui/button";
import { ROUTES } from "@/lib/routes";
import { House } from "@phosphor-icons/react";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

export function NotFoundPage() {
  const { t } = useTranslation(["common", "public"]);

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-background px-4">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute inset-x-0 top-0 h-64 bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.08),transparent_62%)]" />
      </div>
      <motion.div
        className="relative w-full max-w-xl rounded-2xl border border-white/10 bg-card/65 p-8 text-center backdrop-blur-xl"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
          Berryon
        </p>
        <h1 className="mt-3 text-8xl font-bold tracking-tighter">404</h1>
        <p className="mt-4 text-xl text-muted-foreground">{t("public:notFound.title")}</p>
        <p className="mt-2 text-sm text-muted-foreground">{t("public:notFound.description")}</p>
        <Button asChild className="mt-8">
          <Link to={ROUTES.HOME}>
            <House className="mr-2 h-4 w-4" />
            {t("common:actions.backToHome")}
          </Link>
        </Button>
      </motion.div>
    </div>
  );
}
