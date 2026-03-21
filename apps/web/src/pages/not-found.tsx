import { Button } from "@/components/ui/button";
import { ROUTES } from "@/lib/routes";
import { House } from "@phosphor-icons/react";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

export function NotFoundPage() {
  const { t } = useTranslation(["common", "public"]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4">
      <motion.div
        className="text-center"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <h1 className="text-8xl font-bold tracking-tighter">404</h1>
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
