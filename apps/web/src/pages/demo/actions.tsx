import { ArrowCounterClockwiseIcon } from "@phosphor-icons/react";
import { type ReactNode, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { demoCopy } from "./copy";
export function Actions({
  zh,
  temporary,
  saving,
  reset,
  children,
  disabled = false,
}: {
  zh: boolean;
  temporary: boolean;
  saving: boolean;
  reset: () => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  const copy = demoCopy(zh);
  const [open, setOpen] = useState(false);
  return (
    <div className="demo-actions">
      <span role="status" data-temporary={temporary} aria-busy={saving}>
        {saving ? copy.saving : temporary ? copy.tabOnly : copy.stored}
      </span>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogTrigger
          disabled={disabled}
          className="demo-tool"
          title={copy.resetSample}
          aria-label={copy.resetSample}
        >
          <ArrowCounterClockwiseIcon />
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{copy.resetTitle}</AlertDialogTitle>
            <AlertDialogDescription>{copy.resetDescription}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{copy.cancel}</AlertDialogCancel>
            <AlertDialogAction onClick={reset}>{copy.reset}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {children}
    </div>
  );
}
