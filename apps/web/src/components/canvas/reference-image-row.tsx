import { CursorClickIcon, UploadSimpleIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { type RefImage, ReferenceImageStack } from "./reference-image-stack";

export type { RefImage } from "./reference-image-stack";

interface ReferenceImageRowProps {
  refs: RefImage[];
  onRemove: (id: string) => void;
  onUpload: () => void;
  onPickFromCanvas: () => void;
  maxRefs?: number;
  empty?: boolean;
  limitLabel?: string;
  hideAddWhenFull?: boolean;
}

export function ReferenceImageRow({
  refs,
  onRemove,
  onUpload,
  onPickFromCanvas,
  maxRefs,
  empty = false,
  limitLabel,
  hideAddWhenFull = false,
}: ReferenceImageRowProps) {
  const { t } = useTranslation("canvas");

  if (refs.length === 0 && !empty) return null;

  return (
    <div className="relative flex items-center px-3.5 py-1.5">
      <ReferenceImageStack
        refs={refs}
        onRemove={onRemove}
        addLabel={t("unifiedBar.addRef")}
        removeLabel={t("unifiedBar.removeRef")}
        lockedLabel={t("unifiedBar.lockedRef")}
        uploadingLabel={t("unifiedBar.uploadingRef")}
        maxRefs={maxRefs}
        empty={empty}
        limitLabel={limitLabel}
        hideAddWhenFull={hideAddWhenFull}
        addMenuItems={[
          {
            id: "upload",
            label: t("unifiedBar.uploadImage"),
            icon: <UploadSimpleIcon className="h-4 w-4" />,
            onSelect: onUpload,
          },
          {
            id: "canvas",
            label: t("unifiedBar.pickFromCanvas"),
            icon: <CursorClickIcon className="h-4 w-4" />,
            onSelect: onPickFromCanvas,
          },
        ]}
      />
    </div>
  );
}
