import { NODE_FLOW_MUSIC_TRACKS, type NodeFlowDocument } from "@repo/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  audioDisplayName,
  buildNodeFlowTimeline,
  getNodeFlowVoiceoverCandidates,
  setNodeFlowTimelineAudio,
  withNodeFlowTimeline,
} from "@/lib/node-flow-timeline";
import { type Commit, filmCut } from "./film-editor-cut";
import type { NodeFlowTimelineProps } from "./timeline";
import { useVoiceoverChanges } from "./voiceover-changes";

const COMMIT_RETRY_DELAYS: readonly number[] = [400, 800, 1200];

const MUSIC_TRACK_LABEL_KEYS: Record<string, string> = {
  none: "timeline.musicNone",
  "rain-ambient": "timeline.musicRain",
  "soft-pulse": "timeline.musicSoftPulse",
  "night-air": "timeline.musicNightAir",
};

export function useTimelineData({
  document,
  onCommit,
  onChange,
  onUploadAudio,
  beginVoiceoverChange,
  locked = false,
}: NodeFlowTimelineProps) {
  const { t } = useTranslation("nodeFlow");
  const plan = useMemo(() => buildNodeFlowTimeline(document), [document]);
  const beginChange = useVoiceoverChanges(plan.shots, beginVoiceoverChange);
  const videos = useMemo(
    () => filmCut(buildNodeFlowTimeline({ ...document, timeline: undefined })).shots,
    [document],
  );
  const audioNodes = useMemo(() => getNodeFlowVoiceoverCandidates(document), [document]);
  const onChangeRef = useRef(onChange);
  const onCommitRef = useRef(onCommit);
  onChangeRef.current = onChange;
  onCommitRef.current = onCommit;

  const renderedDocumentRef = useRef(document);
  const latestDocumentRef = useRef(document);
  const pendingCommitsRef = useRef(0);
  const commitQueueRef = useRef<Promise<void>>(Promise.resolve());
  if (document !== renderedDocumentRef.current) {
    renderedDocumentRef.current = document;
    if (pendingCommitsRef.current === 0) latestDocumentRef.current = document;
  }

  const blocked = useRef(locked);
  blocked.current = locked;
  const live = useRef(false);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const attemptTimelineCommit: Commit = (update, group) => {
    if (!live.current || blocked.current) return false;
    const commit = onCommitRef.current;
    if (commit) return commit(update, group) !== false;
    const next = update(latestDocumentRef.current);
    if (onChangeRef.current(next) === false) return false;
    latestDocumentRef.current = next;
    return true;
  };

  const retryTimelineCommit = async (attempt: () => boolean) => {
    for (const delay of COMMIT_RETRY_DELAYS) {
      await new Promise((resolve) => setTimeout(resolve, delay));
      if (attempt()) return true;
    }
    return false;
  };

  const applyTimelineUpdate = (
    update: (current: NodeFlowDocument) => NodeFlowDocument,
    isCurrent?: () => boolean,
  ) => {
    const attempt = () => isCurrent?.() === false || attemptTimelineCommit(update);
    const commit = () => (attempt() ? Promise.resolve(true) : retryTimelineCommit(attempt));
    const runsImmediately = pendingCommitsRef.current === 0;
    pendingCommitsRef.current += 1;
    const run = runsImmediately ? commit() : commitQueueRef.current.then(commit);
    commitQueueRef.current = run
      .then(
        () => undefined,
        () => undefined,
      )
      .finally(() => {
        pendingCommitsRef.current -= 1;
      });
    return run;
  };

  const commit: Commit = (update, group) => !locked && attemptTimelineCommit(update, group);
  const audio = plan.audio;
  const musicNode = audio.musicNodeId
    ? document.nodes.find((node) => node.id === audio.musicNodeId)
    : undefined;
  let track: string | null = null;
  if (musicNode)
    track =
      (musicNode.draft.audio?.mode === "music" && musicNode.draft.prompt.trim()) ||
      musicNode.title.trim() ||
      t("timeline.untitledAudio");
  else if (audio.musicUrl) track = audioDisplayName(audio.musicUrl, audio.musicName);
  else if (audio.musicTrack !== "none")
    track = t(MUSIC_TRACK_LABEL_KEYS[audio.musicTrack] ?? "timeline.musicNone");
  const musicInputRef = useRef<HTMLInputElement>(null);
  const [musicUploading, setMusicUploading] = useState(false);
  const [musicUploadError, setMusicUploadError] = useState(false);
  const musicChoice = useRef(0);
  const changeMusicTrack = (value: string) => {
    musicChoice.current++;
    setMusicUploading(false);
    const option = NODE_FLOW_MUSIC_TRACKS.find((o) => o === value);
    setMusicUploadError(
      !commit((doc) => {
        if (option)
          return setNodeFlowTimelineAudio(doc, {
            musicTrack: option,
            musicUrl: null,
            musicName: null,
          });
        const node = doc.nodes.find((n) => n.type === "audio" && `node:${n.id}` === value);
        return node?.media?.url ? setNodeFlowTimelineAudio(doc, { musicNodeId: node.id }) : doc;
      }),
    );
  };
  async function uploadMusicFile(file?: File) {
    if (!file || !onUploadAudio) return;
    const choice = ++musicChoice.current;
    const valid = () => live.current && choice === musicChoice.current;
    setMusicUploading(true);
    setMusicUploadError(false);
    try {
      const uploaded = await onUploadAudio(file, { kind: "music" });
      const saved = await applyTimelineUpdate(
        (doc) =>
          setNodeFlowTimelineAudio(doc, { musicUrl: uploaded.url, musicName: uploaded.name }),
        valid,
      );
      if (!saved && valid()) setMusicUploadError(true);
    } catch {
      if (valid()) setMusicUploadError(true);
    } finally {
      if (valid()) setMusicUploading(false);
    }
  }

  const tracks = audioNodes.flatMap((node) => {
    const url = document.nodes.find((n) => n.id === node.nodeId)?.media?.url;
    return url
      ? [{ id: `node:${node.nodeId}`, title: node.title || t("timeline.untitledAudio"), url }]
      : [];
  });
  const current = audio.musicNodeId
    ? `node:${audio.musicNodeId}`
    : audio.musicUrl
      ? (tracks.find((item) => item.url === audio.musicUrl)?.id ?? null)
      : audio.musicTrack;
  return {
    plan,
    beginChange,
    commit,
    applyTimelineUpdate,
    videos,
    audioNodes,
    track,
    tracks,
    current,
    musicInputRef,
    musicUploading,
    musicUploadError,
    changeMusicTrack,
    uploadMusicFile,
  };
}

export function appendFilmClips(doc: NodeFlowDocument, ids: string[]) {
  const latest = buildNodeFlowTimeline(doc);
  const all = buildNodeFlowTimeline({ ...doc, timeline: undefined });
  const available = new Map(all.shots.map((shot) => [shot.nodeId, shot]));
  for (const shot of latest.shots) available.delete(shot.nodeId);
  const added = Array.from(new Set(ids)).flatMap((id) => {
    const shot = available.get(id);
    return shot?.mediaUrl ? [shot] : [];
  });
  if (!added.length || latest.shots.length + added.length > 100) return doc;
  return withNodeFlowTimeline(doc, { ...latest, shots: [...latest.shots, ...added] });
}
