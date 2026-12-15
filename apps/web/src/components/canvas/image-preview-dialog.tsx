import { useEditor } from "tldraw";
import { ImagePreviewView, type ImagePreviewViewProps } from "./image-preview-view";

export type ImagePreviewDialogProps = Omit<ImagePreviewViewProps, "editor" | "actions">;

export function ImagePreviewDialog(props: ImagePreviewDialogProps) {
  const editor = useEditor();
  return <ImagePreviewView {...props} editor={editor} />;
}
