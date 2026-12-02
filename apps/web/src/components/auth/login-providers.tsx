import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "../ui/accordion";

export function LoginProviders({ children, more }: { children: ReactNode; more?: ReactNode }) {
  const { t } = useTranslation("auth");
  return (
    <div>
      <div className="grid auto-cols-fr grid-flow-col gap-2">{children}</div>
      {more && (
        <Accordion type="single" collapsible>
          <AccordionItem value="more">
            <AccordionTrigger>{t("moreOptions")}</AccordionTrigger>
            <AccordionContent>{more}</AccordionContent>
          </AccordionItem>
        </Accordion>
      )}
    </div>
  );
}
