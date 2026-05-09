import { CanvasTaskListModal } from "./task-center/canvas-task-list-modal";

interface PublishModalProps {
  projectId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function PublishModal({ projectId, open, onOpenChange }: PublishModalProps) {
  return (
    <CanvasTaskListModal
      projectId={projectId}
      open={open}
      onOpenChange={onOpenChange}
      purpose="publish"
    />
  );
}
