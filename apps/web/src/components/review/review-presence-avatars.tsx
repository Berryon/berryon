import type { ReviewPresence } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  getReviewGuestNumber,
  getReviewPeople,
  isSelfReviewPresence,
  reviewPresenceColor,
  reviewPresenceKey,
} from "@/lib/review-presence-people";
import { cn } from "@/lib/utils";

export function ReviewPresenceAvatars({
  presence,
  viewerId,
  connectionId,
}: {
  presence: ReviewPresence[];
  viewerId: string | null;
  connectionId?: string;
}) {
  const { t } = useTranslation("review");
  const people = getReviewPeople(presence);
  const guestCount = people.filter((person) => !person.user).length;
  const members = people.map((person) => {
    let name = person.user?.name || t("guest");
    if (!person.user && guestCount > 1) {
      name = t("numberedGuest", { number: getReviewGuestNumber(person, people) });
    }
    const self = isSelfReviewPresence(person, viewerId, connectionId);
    const role = t(person.isOwner ? "ownerRole" : "viewerRole");
    const label = t("personLabel", { name, role, self: self ? t("youSuffix") : "" });
    return { person, name, self, role, label };
  });
  members.sort(
    (a, b) =>
      Number(b.self) - Number(a.self) ||
      reviewPresenceKey(a.person).localeCompare(reviewPresenceKey(b.person)),
  );
  const memberList = (
    <PopoverContent
      align="end"
      style={{ zIndex: 400 }}
      className="w-64 max-w-[calc(100vw-2rem)] p-3 overscroll-contain"
      aria-label={t("online", { count: people.length })}
      onWheel={(event) => {
        if (event.deltaX > 0) event.preventDefault();
      }}
    >
      <p className="mb-2 text-xs text-muted-foreground">{t("online", { count: people.length })}</p>
      <ul className="max-h-64 space-y-2 overflow-y-auto overscroll-contain">
        {members.map(({ person, name, self, role }) => (
          <li key={reviewPresenceKey(person)} className="flex items-center gap-2 text-sm">
            <span
              aria-hidden="true"
              className="flex size-7 shrink-0 items-center justify-center rounded-full text-xs"
              style={{ backgroundColor: reviewPresenceColor(person), color: "#172033" }}
            >
              {name.slice(0, 1)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate">
                {name}
                {self && t("youSuffix")}
              </span>
              <span className="block text-xs text-muted-foreground">{role}</span>
            </span>
          </li>
        ))}
      </ul>
    </PopoverContent>
  );
  return (
    <fieldset
      className="flex shrink-0 items-center -space-x-1"
      aria-label={t("online", { count: people.length })}
    >
      {members.slice(0, 3).map(({ person, name, self, label }, index) => (
        <Popover key={reviewPresenceKey(person)}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              size="icon"
              variant="secondary"
              title={label}
              aria-label={label}
              className={cn(
                "size-7 rounded-full border border-border text-xs sm:size-8",
                index > 0 && "hidden sm:inline-flex",
                self && "ring-2 ring-foreground ring-offset-1 ring-offset-background",
              )}
              style={{ backgroundColor: reviewPresenceColor(person), color: "#172033" }}
            >
              {name.slice(0, 1)}
            </Button>
          </PopoverTrigger>
          {memberList}
        </Popover>
      ))}
      {people.length > 1 && (
        <Popover>
          <PopoverTrigger asChild>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className={cn(
                "h-7 rounded-full px-2 text-xs sm:h-8",
                people.length <= 3 && "sm:hidden",
              )}
              aria-label={t("showPeople", { count: people.length })}
            >
              <span className="sm:hidden">+{people.length - 1}</span>
              <span className="hidden sm:inline">+{people.length - 3}</span>
            </Button>
          </PopoverTrigger>
          {memberList}
        </Popover>
      )}
    </fieldset>
  );
}
