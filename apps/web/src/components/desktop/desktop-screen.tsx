import { type ReactNode, useEffect, useId, useRef } from "react";

import { LogoIcon } from "@/components/common/logo";

export function DesktopScreen({ title, children }: { title: string; children: ReactNode }) {
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const show = () => {
      if (!dialog.open) dialog.showModal();
    };
    show();
    dialog.addEventListener("close", show);
    return () => {
      dialog.removeEventListener("close", show);
      dialog.close();
    };
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new title is a new step.
  useEffect(() => titleRef.current?.focus(), [title]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      data-canvas-shortcuts="off"
      onCancel={(event) => event.preventDefault()}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto border-0 bg-background p-0 text-foreground backdrop:bg-background"
    >
      <div className="flex min-h-full flex-col items-center justify-center px-8 py-10">
        <LogoIcon className="size-14" />
        <h1
          ref={titleRef}
          id={titleId}
          tabIndex={-1}
          className="mt-5 text-center text-[22px] font-semibold tracking-tight text-balance outline-hidden"
        >
          {title}
        </h1>
        {children}
      </div>
    </dialog>
  );
}
