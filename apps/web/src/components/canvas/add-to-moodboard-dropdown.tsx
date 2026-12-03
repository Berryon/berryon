import { ImagesSquareIcon } from "@phosphor-icons/react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { useSaveFromCanvas } from "@/hooks/use-assets";
import { useAddMoodboardItems, useMoodboardList } from "@/hooks/use-moodboards";
import { type DropdownOption, ToolbarDropdownButton } from "./toolbar-dropdown-button";

interface AddToMoodboardDropdownProps {
  imageIds: string[];
  disabled?: boolean;
  buttonClassName?: string;
}

export function AddToMoodboardDropdown({
  imageIds,
  disabled = false,
  buttonClassName,
}: AddToMoodboardDropdownProps) {
  const { t } = useTranslation("canvas");
  const uniqueImageIds = useMemo(() => [...new Set(imageIds.filter(Boolean))], [imageIds]);
  const saveFromCanvas = useSaveFromCanvas({ showToast: false });
  const addMoodboardItems = useAddMoodboardItems();
  const { data: moodboardList, isLoading } = useMoodboardList({ enabled: !disabled });
  const isPending = saveFromCanvas.isPending || addMoodboardItems.isPending || isLoading;

  const options = useMemo<DropdownOption<string>[]>(() => {
    const moodboards = moodboardList?.items ?? [];
    return moodboards.map((moodboard) => ({
      value: moodboard.id,
      label: moodboard.name,
      sublabel: t("floatingToolbar.moodboardImageCount", { count: moodboard.imageCount }),
    }));
  }, [moodboardList?.items, t]);

  const handleSelect = async (value: string) => {
    if (uniqueImageIds.length === 0) return;

    try {
      const savedAssetIds: string[] = [];
      for (const imageId of uniqueImageIds) {
        const asset = await saveFromCanvas.mutateAsync({ aiImageId: imageId });
        savedAssetIds.push(asset.id);
      }

      await addMoodboardItems.mutateAsync({
        moodboardId: value,
        assetIds: savedAssetIds,
      });
      toast.success(t("floatingToolbar.addedToMoodboard"));
    } catch {
      toast.error(t("floatingToolbar.addToMoodboardFailed"));
    }
  };

  return (
    <ToolbarDropdownButton
      icon={<ImagesSquareIcon className="h-4 w-4" />}
      label={t("floatingToolbar.addToMoodboard")}
      options={options}
      onSelect={handleSelect}
      disabled={disabled || uniqueImageIds.length === 0 || (!isLoading && options.length === 0)}
      loading={isPending}
      loadingIcon={<BerryOrbit />}
      loadingLabel={t("floatingToolbar.addingToMoodboard")}
      buttonClassName={buttonClassName}
      title={
        uniqueImageIds.length > 0
          ? t("floatingToolbar.addToMoodboard")
          : t("floatingToolbar.addToMoodboardUnavailable")
      }
    />
  );
}
