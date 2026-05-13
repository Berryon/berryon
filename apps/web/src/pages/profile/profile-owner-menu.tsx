import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getProfileRoute } from "@/lib/routes";
import { CopyIcon, DotsThreeVertical, PencilSimple, SquaresFour } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

interface ProfileOwnerMenuProps {
  handle: string;
}

export function ProfileOwnerMenu({ handle }: ProfileOwnerMenuProps) {
  const { t } = useTranslation("projects");

  const handleCopyProfileLink = async () => {
    try {
      const profilePath = getProfileRoute(handle);
      const profileUrl =
        typeof window === "undefined" ? profilePath : `${window.location.origin}${profilePath}`;
      await navigator.clipboard.writeText(profileUrl);
      toast.success(t("profile.owner.copySuccess"));
    } catch {
      toast.error(t("profile.owner.copyFailed"));
    }
  };

  return (
    <div className="flex items-center gap-2">
      <Button type="button" variant="outline" size="sm" disabled title={t("profile.owner.pending")}>
        <PencilSimple className="h-4 w-4" aria-hidden="true" />
        {t("profile.owner.editProfile")}
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="icon" aria-label={t("profile.owner.menu")}>
            <DotsThreeVertical className="h-4 w-4" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={handleCopyProfileLink}>
            <CopyIcon className="h-4 w-4" aria-hidden="true" />
            {t("profile.owner.copyLink")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled>
            <PencilSimple className="h-4 w-4" aria-hidden="true" />
            {t("profile.owner.editProfile")}
          </DropdownMenuItem>
          <DropdownMenuItem disabled>
            <SquaresFour className="h-4 w-4" aria-hidden="true" />
            {t("profile.owner.managePosts")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
