import type { AgentMessagePinsSegment } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { ComposerPinBadge } from "./chat-composer-pin-node";

/** Pins sent with a user message, in the order the Agent received them. */
export function UserPinList({ segment }: { segment: AgentMessagePinsSegment }) {
  const { t } = useTranslation("canvas");
  return (
    <span data-user-pin-list className="mt-1.5 flex flex-col gap-1">
      {segment.items.map((pin) => (
        <span
          key={pin.id}
          data-user-pin={pin.number}
          className="flex min-w-0 items-start gap-1.5 text-[13px] leading-5"
        >
          <ComposerPinBadge number={pin.number} className="mt-px" />
          <span className={pin.note ? "wrap-break-word" : "text-muted-foreground"}>
            {pin.note || t("chat.pins.noNote")}
          </span>
        </span>
      ))}
    </span>
  );
}
