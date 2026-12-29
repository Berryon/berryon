import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { useCreateProject } from "@/hooks/use-projects";
import { offerAiSource } from "@/lib/api-keys";
import { getCurrentUserId } from "@/lib/auth-client";
import { uploadCanvasReferenceFile } from "@/lib/canvas-reference-upload";
import {
  createDefaultGenerationParams,
  createPendingGenerationDraft,
} from "@/lib/generation-params";
import { savePendingGenerationDraft } from "@/lib/pending-generation-draft-storage";
import { createProjectDescriptionPreview } from "@/lib/project-fields";
import { getCanvasRoute } from "@/lib/routes";
import type { StudioReferenceItem } from "./studio-composer-dock";

export const MAX_AGENT_REFERENCES = 14;

export type StudioAgentComposer = ReturnType<typeof useStudioAgentComposer>;

export function useStudioAgentComposer({
  prompt,
  ownerId,
  onRequireAuth,
  onSubmitted,
}: {
  prompt: string;
  ownerId: string | undefined;
  onRequireAuth: () => void;
  onSubmitted: () => void;
}) {
  const { t } = useTranslation("projects");
  const navigate = useNavigate();
  const createProject = useCreateProject();
  const [references, setReferences] = useState<StudioReferenceItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const referencesRef = useRef(references);
  const filesRef = useRef(new Map<string, File>());
  const projectIdRef = useRef<string | null>(null);
  const submittingRef = useRef(false);
  const lifetimeRef = useRef<AbortController | null>(null);

  const commit = useCallback((update: (items: StudioReferenceItem[]) => StudioReferenceItem[]) => {
    referencesRef.current = update(referencesRef.current);
    setReferences(referencesRef.current);
  }, []);

  useEffect(() => {
    const lifetime = new AbortController();
    lifetimeRef.current = lifetime;
    return () => {
      lifetime.abort();
      for (const item of referencesRef.current) URL.revokeObjectURL(item.previewUrl);
    };
  }, []);

  const upload = useCallback(
    async (id: string, file: File) => {
      const patch = (next: Partial<StudioReferenceItem>) =>
        commit((items) => items.map((item) => (item.id === id ? { ...item, ...next } : item)));
      const signal = lifetimeRef.current?.signal;
      if (!ownerId || !signal || signal.aborted) return;
      patch({ uploading: true, failed: false, errorMessage: undefined });
      try {
        const { r2Url } = await uploadCanvasReferenceFile(file, { ownerId, signal });
        if (signal.aborted) return;
        filesRef.current.delete(id);
        patch({ uploading: false, uploadedUrl: r2Url });
      } catch (error) {
        if (signal.aborted) return;
        const message = error instanceof Error ? error.message : t("home.referenceUpload.failed");
        patch({ uploading: false, failed: true, errorMessage: message });
        if (referencesRef.current.some((item) => item.id === id)) toast.error(message);
      }
    },
    [commit, ownerId, t],
  );

  const addFiles = useCallback(
    (files: readonly File[]) => {
      if (!ownerId) {
        onRequireAuth();
        return;
      }
      if (submittingRef.current) return;
      const accepted = files.slice(0, MAX_AGENT_REFERENCES - referencesRef.current.length);
      if (accepted.length < files.length) {
        toast.info(t("home.referenceUpload.limit", { count: MAX_AGENT_REFERENCES }));
      }
      for (const file of accepted) {
        const id = crypto.randomUUID();
        filesRef.current.set(id, file);
        commit((items) => [
          ...items,
          { id, previewUrl: URL.createObjectURL(file), uploading: true },
        ]);
        void upload(id, file);
      }
    },
    [commit, onRequireAuth, ownerId, t, upload],
  );

  const remove = useCallback(
    (id: string) => {
      filesRef.current.delete(id);
      const target = referencesRef.current.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      commit((items) => items.filter((item) => item.id !== id));
    },
    [commit],
  );

  const retry = useCallback(
    (id: string) => {
      const file = filesRef.current.get(id);
      if (file) void upload(id, file);
    },
    [upload],
  );

  const canSubmit =
    !submitting &&
    (prompt.trim().length > 0 || references.length > 0) &&
    references.every((item) => item.uploadedUrl);

  const submit = async () => {
    if (!canSubmit || submittingRef.current) return;
    if (!ownerId) {
      onRequireAuth();
      return;
    }
    if (offerAiSource()) return;
    const signal = lifetimeRef.current?.signal;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const draft = {
        ...createPendingGenerationDraft(prompt, createDefaultGenerationParams(), {
          referenceImages: references.flatMap((item) => item.uploadedUrl ?? []),
        }),
        mode: "agent" as const,
      };
      projectIdRef.current ??= (
        await createProject.mutateAsync({
          name: draft.prompt.slice(0, 50) || t("home.untitled"),
          description: createProjectDescriptionPreview(draft.prompt),
          isPublic: false,
        })
      ).id;
      if (signal?.aborted || getCurrentUserId() !== ownerId) return;
      if (!savePendingGenerationDraft(projectIdRef.current, draft)) {
        throw new Error(t("home.draftSaveFailed"));
      }
      onSubmitted();
      navigate(getCanvasRoute(projectIdRef.current));
    } catch (error) {
      if (signal?.aborted) return;
      toast.error(error instanceof Error ? error.message : t("home.createCanvasFailed"));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return { references, addFiles, remove, retry, canSubmit, submitting, submit };
}
