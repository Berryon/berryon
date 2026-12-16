import { useEditor } from "tldraw";
import { VideoPreviewView, type VideoPreviewViewProps } from "./video-preview-view";

export type VideoPreviewDialogProps = Omit<VideoPreviewViewProps, "editor" | "actions">;

export function VideoPreviewDialog(props: VideoPreviewDialogProps) {
  const editor = useEditor();
  return <VideoPreviewView {...props} editor={editor} />;
}
