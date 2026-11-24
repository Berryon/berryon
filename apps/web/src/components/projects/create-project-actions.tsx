import { Plus } from "@phosphor-icons/react";
import { type ReactElement, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useProjectActions } from "@/hooks/use-project-actions";
import { cn } from "@/lib/utils";
import { CreateProjectDialog } from "./create-project-dialog";

/** /projects header action. The chooser decides whether the project opens as canvas or Flow. */
export function CreateProjectActions(props: { className?: string }): ReactElement {
  const { t } = useTranslation(["projects"]);
  const { pending } = useProjectActions("create");
  const [chooserOpen, setChooserOpen] = useState(false);

  return (
    <div className={cn("flex flex-wrap items-center gap-2", props.className)} aria-busy={pending}>
      <Button
        type="button"
        className="h-10 px-4 text-sm"
        disabled={pending}
        onClick={() => setChooserOpen(true)}
      >
        <Plus className="mr-1 h-5 w-5" aria-hidden />
        {pending ? t("page.creating") : t("page.newProject")}
      </Button>
      <CreateProjectDialog open={chooserOpen} onOpenChange={setChooserOpen} />
    </div>
  );
}
