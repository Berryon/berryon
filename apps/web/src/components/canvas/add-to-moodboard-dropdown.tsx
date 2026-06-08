import { useSaveFromCanvas } from "@/hooks/use-assets";
import { useAddMoodboardItems, useCreateMoodboard, useMoodboardList } from "@/hooks/use-moodboards";
import { ImagesSquareIcon, SpinnerGapIcon } from "@phosphor-icons/react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type DropdownOption, ToolbarDropdownButton } from "./toolbar-dropdown-button";

const CREATE_MOODBOARD_VALUE = "__create_moodboard_from_canvas__";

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
  const createMoodboard = useCreateMoodboard();
  const addMoodboardItems = useAddMoodboardItems();
  const { data: moodboardList } = useMoodboardList({ enabled: !disabled });
  const isPending =
    saveFromCanvas.isPending || createMoodboard.isPending || addMoodboardItems.isPending;

  const options = useMemo<DropdownOption<string>[]>(() => {
    const moodboards = moodboardList?.items ?? [];
    return [
      {
        value: CREATE_MOODBOARD_VALUE,
        label: t("floatingToolbar.createMoodboardFromSelection"),
        description: t("floatingToolbar.createMoodboardFromSelectionDescription", {
          count: uniqueImageIds.length,
        }),
      },
      ...moodboards.map((moodboard) => ({
        value: moodboard.id,
        label: moodboard.name,
        sublabel: t("floatingToolbar.moodboardImageCount", { count: moodboard.imageCount }),
      })),
    ];
  }, [moodboardList?.items, t, uniqueImageIds.length]);

  const handleSelect = async (value: string) => {
    if (uniqueImageIds.length === 0) return;

    try {
      const savedAssetIds: string[] = [];
      for (const imageId of uniqueImageIds) {
        const asset = await saveFromCanvas.mutateAsync({ aiImageId: imageId });
        savedAssetIds.push(asset.id);
      }

      if (value === CREATE_MOODBOARD_VALUE) {
        await createMoodboard.mutateAsync({
          name: t("floatingToolbar.newMoodboardName"),
          assetIds: savedAssetIds,
        });
        return;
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
      disabled={disabled || uniqueImageIds.length === 0}
      loading={isPending}
      loadingIcon={<SpinnerGapIcon className="h-4 w-4 animate-spin" />}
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
