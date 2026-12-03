import {
  FilmStrip,
  Image as ImageIcon,
  Pause,
  Play,
  Plus,
  UploadSimple,
  Waveform,
  X,
} from "@phosphor-icons/react";
import { type ClipboardEvent, type DragEvent, useEffect, useRef, useState } from "react";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { CdnImage } from "@/components/common/cdn-image";
import type { PublicMediaUiCopy } from "./public-media-copy";

export type PublicReferenceImageItem = {
  badge?: string;
  error?: string | null;
  id: string;
  mentionToken?: string;
  name?: string | null;
  previewUrl: string | null;
  uploading?: boolean;
};

export type PublicReferenceClipItem = {
  error?: string | null;
  id: string;
  mentionToken?: string;
  name?: string | null;
  previewUrl: string;
  seconds: number;
  uploading?: boolean;
};

type Props = {
  acceptAudio?: string;
  acceptImage?: string;
  acceptVideo?: string;
  audios?: readonly PublicReferenceClipItem[];
  copy: PublicMediaUiCopy;
  description?: string | null;
  disabled?: boolean;
  error?: string | null;
  images: readonly PublicReferenceImageItem[];
  inputIdPrefix: string;
  maxAudios?: number;
  maxImages?: number;
  maxTotalSecondsPerType?: number;
  maxVideos?: number;
  onAddAudios?: (files: readonly File[]) => void;
  onAddImages?: (files: readonly File[]) => void;
  onAddVideos?: (files: readonly File[]) => void;
  onInsertMention?: (token: string) => void;
  onRemoveAudio?: (id: string, index: number) => void;
  onRemoveImage: (id: string, index: number) => void;
  onRemoveVideo?: (id: string, index: number) => void;
  testId?: string;
  title?: string | null;
  videos?: readonly PublicReferenceClipItem[];
};

const DEFAULT_IMAGE_ACCEPT = "image/png,image/jpeg,image/webp";

/**
 * Shared Reference Media Dock for both image-only models (Seedance, Long Image, Private Avatar)
 * and multimodal omni-reference models (MAGI-2: images + videos + audio).
 *
 * Supports drag-and-drop (auto-routed by MIME), clipboard paste, multi-file selection,
 * visual thumbnail / first-frame / audio-playback previews, live quota & duration budgets,
 * and click-to-insert `@image1` / `@video1` / `@audio1` prompt chips.
 */
export function PublicReferenceMediaDock({
  acceptAudio,
  acceptImage = DEFAULT_IMAGE_ACCEPT,
  acceptVideo,
  audios = [],
  copy,
  description,
  disabled = false,
  error,
  images,
  inputIdPrefix,
  maxAudios = 0,
  maxImages = 0,
  maxTotalSecondsPerType,
  maxVideos = 0,
  onAddAudios,
  onAddImages,
  onAddVideos,
  onInsertMention,
  onRemoveAudio,
  onRemoveImage,
  onRemoveVideo,
  testId = "public-reference-dock",
  title,
  videos = [],
}: Props) {
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [dropWarning, setDropWarning] = useState<string | null>(null);
  const [justInsertedToken, setJustInsertedToken] = useState<string | null>(null);

  const supportsVideo = Boolean(acceptVideo && maxVideos > 0 && onAddVideos);
  const supportsAudio = Boolean(acceptAudio && maxAudios > 0 && onAddAudios);
  const isMultimodal = supportsVideo || supportsAudio;

  const canAddImage = Boolean(onAddImages) && !disabled && images.length < maxImages;
  const canAddVideo = supportsVideo && !disabled && videos.length < maxVideos;
  const canAddAudio = supportsAudio && !disabled && audios.length < maxAudios;
  const canAddAny = canAddImage || canAddVideo || canAddAudio;

  const videoSeconds = sumSeconds(videos);
  const audioSeconds = sumSeconds(audios);
  const videoBudgetExceeded =
    maxTotalSecondsPerType !== undefined && videoSeconds > maxTotalSecondsPerType;
  const audioBudgetExceeded =
    maxTotalSecondsPerType !== undefined && audioSeconds > maxTotalSecondsPerType;
  const totalCount = images.length + videos.length + audios.length;

  useEffect(
    () => () => {
      audioPlayerRef.current?.pause();
      audioPlayerRef.current = null;
    },
    [],
  );

  function stopAudio() {
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current = null;
    }
    setPlayingAudioId(null);
  }

  function toggleAudioPreview(clip: PublicReferenceClipItem) {
    if (playingAudioId === clip.id) {
      stopAudio();
      return;
    }
    stopAudio();
    const player = new Audio(clip.previewUrl);
    player.onended = () => setPlayingAudioId(null);
    player.onerror = () => setPlayingAudioId(null);
    audioPlayerRef.current = player;
    setPlayingAudioId(clip.id);
    void player.play().catch(() => setPlayingAudioId(null));
  }

  function handleMentionClick(token: string) {
    if (!onInsertMention || disabled) return;
    onInsertMention(token);
    setJustInsertedToken(token);
    window.setTimeout(() => {
      setJustInsertedToken((current) => (current === token ? null : current));
    }, 900);
  }

  function dispatchMixedFiles(fileList: readonly File[]) {
    if (disabled || fileList.length === 0) return;
    setDropWarning(null);
    const nextImages: File[] = [];
    const nextVideos: File[] = [];
    const nextAudios: File[] = [];
    let rejected = 0;

    for (const file of fileList) {
      if (file.type.startsWith("image/") && onAddImages && maxImages > 0) {
        nextImages.push(file);
      } else if (file.type.startsWith("video/") && supportsVideo) {
        nextVideos.push(file);
      } else if (file.type.startsWith("audio/") && supportsAudio) {
        nextAudios.push(file);
      } else {
        rejected += 1;
      }
    }

    if (nextImages.length > 0 && canAddImage) {
      onAddImages?.(nextImages.slice(0, maxImages - images.length));
    }
    if (nextVideos.length > 0 && canAddVideo) {
      onAddVideos?.(nextVideos.slice(0, maxVideos - videos.length));
    }
    if (nextAudios.length > 0 && canAddAudio) {
      onAddAudios?.(nextAudios.slice(0, maxAudios - audios.length));
    }
    if (
      rejected > 0 &&
      nextImages.length === 0 &&
      nextVideos.length === 0 &&
      nextAudios.length === 0
    ) {
      setDropWarning(copy.unsupportedFileType);
    }
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    if (!canAddAny) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    if (!dragging) setDragging(true);
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setDragging(false);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    if (!canAddAny) return;
    dispatchMixedFiles(Array.from(event.dataTransfer.files ?? []));
  }

  function handlePaste(event: ClipboardEvent<HTMLDivElement>) {
    if (!canAddAny) return;
    const files = Array.from(event.clipboardData?.files ?? []);
    if (files.length === 0) return;
    event.preventDefault();
    dispatchMixedFiles(files);
  }

  const visualGridCols = !isMultimodal && maxImages <= 2 ? "grid-cols-2" : "grid-cols-3";
  const combinedError = error ?? dropWarning ?? images.find((item) => item.error)?.error ?? null;

  return (
    <section
      aria-label={title ?? copy.imageLabel}
      className="mt-4 grid min-w-0 gap-2.5"
      data-testid={testId}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      onPaste={handlePaste}
    >
      {title ? (
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-foreground text-sm">{title}</span>
          {!isMultimodal && maxImages > 0 ? (
            <span className="rounded-full bg-muted px-2 py-0.5 font-medium text-[11px] text-muted-foreground">
              {images.length}/{maxImages}
            </span>
          ) : null}
        </div>
      ) : null}

      {isMultimodal ? (
        <div
          className="flex flex-wrap items-center gap-1.5 text-[11px]"
          data-testid={`${testId}-quotas`}
        >
          {maxImages > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-muted/70 px-2 py-0.5 text-muted-foreground">
              <ImageIcon className="h-3 w-3" />
              {copy.imageLabel} {images.length}/{maxImages}
            </span>
          ) : null}
          {supportsVideo ? (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${
                videoBudgetExceeded
                  ? "bg-destructive/15 font-medium text-destructive"
                  : "bg-muted/70 text-muted-foreground"
              }`}
            >
              <FilmStrip className="h-3 w-3" />
              {copy.videoLabel} {videos.length}/{maxVideos}
              {maxTotalSecondsPerType
                ? ` · ${formatSeconds(videoSeconds)}/${maxTotalSecondsPerType}s`
                : ""}
            </span>
          ) : null}
          {supportsAudio ? (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${
                audioBudgetExceeded
                  ? "bg-destructive/15 font-medium text-destructive"
                  : "bg-muted/70 text-muted-foreground"
              }`}
            >
              <Waveform className="h-3 w-3" />
              {copy.audioLabel} {audios.length}/{maxAudios}
              {maxTotalSecondsPerType
                ? ` · ${formatSeconds(audioSeconds)}/${maxTotalSecondsPerType}s`
                : ""}
            </span>
          ) : null}
        </div>
      ) : null}

      {description ? (
        <p className="text-muted-foreground text-xs leading-5">{description}</p>
      ) : null}

      {/* Hidden native inputs triggered by dropzone or quick-add pills */}
      {maxImages > 0 && onAddImages ? (
        <input
          accept={acceptImage}
          aria-label={copy.addImages}
          className="sr-only"
          disabled={!canAddImage}
          id={`${inputIdPrefix}-image-input`}
          multiple={maxImages - images.length > 1}
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = "";
            if (files.length > 0) onAddImages(files.slice(0, maxImages - images.length));
          }}
          ref={imageInputRef}
          type="file"
        />
      ) : null}
      {supportsVideo ? (
        <input
          accept={acceptVideo}
          aria-label={copy.addVideo}
          className="sr-only"
          disabled={!canAddVideo}
          id={`${inputIdPrefix}-video-input`}
          multiple={maxVideos - videos.length > 1}
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = "";
            if (files.length > 0) onAddVideos?.(files.slice(0, maxVideos - videos.length));
          }}
          ref={videoInputRef}
          type="file"
        />
      ) : null}
      {supportsAudio ? (
        <input
          accept={acceptAudio}
          aria-label={copy.addAudio}
          className="sr-only"
          disabled={!canAddAudio}
          id={`${inputIdPrefix}-audio-input`}
          multiple={maxAudios - audios.length > 1}
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = "";
            if (files.length > 0) onAddAudios?.(files.slice(0, maxAudios - audios.length));
          }}
          ref={audioInputRef}
          type="file"
        />
      ) : null}

      {/* Unified dropzone & quick-add bar */}
      {isMultimodal ? (
        <div
          className={`rounded-xl border border-dashed p-3 transition-all ${
            dragging
              ? "border-primary bg-primary/8 ring-2 ring-primary/20"
              : "border-border/90 bg-muted/25"
          } ${!canAddAny ? "opacity-60" : ""}`}
        >
          <div className="flex items-center gap-2 text-muted-foreground text-xs">
            <UploadSimple className="h-4 w-4 shrink-0" />
            <span>{canAddAny ? copy.dropReferencesHint : copy.slotsFull}</span>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {maxImages > 0 && onAddImages ? (
              <button
                className="inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-background px-2.5 py-1.5 font-medium text-foreground text-xs transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-45"
                data-testid={`${testId}-add-image`}
                disabled={!canAddImage}
                onClick={() => imageInputRef.current?.click()}
                type="button"
              >
                <Plus className="h-3.5 w-3.5" />
                <ImageIcon className="h-3.5 w-3.5 text-muted-foreground" />
                {copy.addImage}
              </button>
            ) : null}
            {supportsVideo ? (
              <button
                className="inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-background px-2.5 py-1.5 font-medium text-foreground text-xs transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-45"
                data-testid={`${testId}-add-video`}
                disabled={!canAddVideo}
                onClick={() => videoInputRef.current?.click()}
                type="button"
              >
                <Plus className="h-3.5 w-3.5" />
                <FilmStrip className="h-3.5 w-3.5 text-muted-foreground" />
                {copy.addVideo}
              </button>
            ) : null}
            {supportsAudio ? (
              <button
                className="inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-background px-2.5 py-1.5 font-medium text-foreground text-xs transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-45"
                data-testid={`${testId}-add-audio`}
                disabled={!canAddAudio}
                onClick={() => audioInputRef.current?.click()}
                type="button"
              >
                <Plus className="h-3.5 w-3.5" />
                <Waveform className="h-3.5 w-3.5 text-muted-foreground" />
                {copy.addAudio}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      {!isMultimodal && canAddImage ? (
        <button
          className={`flex w-full items-center justify-center gap-2 rounded-xl border border-dashed px-3 py-3 text-xs transition-all ${
            dragging
              ? "border-primary bg-primary/8 text-primary ring-2 ring-primary/20"
              : "border-border/90 bg-muted/25 text-muted-foreground hover:border-foreground/35 hover:bg-muted/45 hover:text-foreground"
          } disabled:cursor-not-allowed disabled:opacity-50`}
          data-testid={`${testId}-add-image`}
          disabled={!canAddImage}
          onClick={() => imageInputRef.current?.click()}
          type="button"
        >
          <UploadSimple className="h-4 w-4 shrink-0" />
          <span className="font-medium text-foreground">{copy.addImages}</span>
          <span>· {copy.pasteSupported}</span>
        </button>
      ) : null}

      {/* Visual thumbnails grid (images + videos) */}
      {images.length > 0 || videos.length > 0 ? (
        <div className={`grid ${visualGridCols} gap-2`} data-testid={`${testId}-visual-grid`}>
          {images.map((item, index) => {
            const token = item.mentionToken ?? `@image${index + 1}`;
            const label = item.badge ?? (onInsertMention ? token : `#${index + 1}`);
            return (
              <div
                className="group relative aspect-square overflow-hidden rounded-xl border border-border/80 bg-muted/35"
                key={item.id}
              >
                {item.previewUrl ? (
                  <CdnImage
                    alt={item.name ?? label}
                    className="h-full w-full object-cover"
                    src={item.previewUrl}
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                    <ImageIcon className="h-5 w-5" />
                  </div>
                )}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />
                {onInsertMention ? (
                  <button
                    className={`absolute bottom-1.5 left-1.5 rounded-md px-1.5 py-0.5 font-medium text-[11px] backdrop-blur-xs transition-colors ${
                      justInsertedToken === token
                        ? "bg-primary text-primary-foreground"
                        : "bg-black/60 text-white hover:bg-primary hover:text-primary-foreground"
                    }`}
                    data-testid={`${testId}-mention-${token}`}
                    disabled={disabled || Boolean(item.uploading)}
                    onClick={() => handleMentionClick(token)}
                    title={copy.insertMentionHint}
                    type="button"
                  >
                    {justInsertedToken === token ? `${token} ✓` : token}
                  </button>
                ) : (
                  <span className="pointer-events-none absolute bottom-1.5 left-1.5 max-w-[75%] truncate rounded-md bg-black/60 px-1.5 py-0.5 font-medium text-[11px] text-white backdrop-blur-xs">
                    {label}
                  </span>
                )}
                <button
                  aria-label={`${copy.remove} ${label}`}
                  className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-xs transition-colors hover:bg-destructive disabled:opacity-40"
                  disabled={disabled}
                  onClick={() => onRemoveImage(item.id, index)}
                  title={copy.remove}
                  type="button"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
                {item.uploading ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-background/75 text-foreground backdrop-blur-[2px]">
                    <BerryonLoader size="inline" />
                    <span className="font-medium text-[10px]">{copy.uploading}</span>
                  </div>
                ) : null}
              </div>
            );
          })}

          {videos.map((clip, index) => {
            const token = clip.mentionToken ?? `@video${index + 1}`;
            return (
              <div
                className="group relative aspect-square overflow-hidden rounded-xl border border-border/80 bg-black/85"
                key={clip.id}
              >
                <video
                  className="h-full w-full object-cover"
                  muted
                  playsInline
                  preload="metadata"
                  src={clip.previewUrl}
                />
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs">
                    <Play className="h-3.5 w-3.5" weight="fill" />
                  </span>
                </div>
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/75 via-black/30 to-transparent" />
                {onInsertMention ? (
                  <button
                    className={`absolute bottom-1.5 left-1.5 rounded-md px-1.5 py-0.5 font-medium text-[11px] backdrop-blur-xs transition-colors ${
                      justInsertedToken === token
                        ? "bg-primary text-primary-foreground"
                        : "bg-black/65 text-white hover:bg-primary hover:text-primary-foreground"
                    }`}
                    data-testid={`${testId}-mention-${token}`}
                    disabled={disabled || Boolean(clip.uploading)}
                    onClick={() => handleMentionClick(token)}
                    title={copy.insertMentionHint}
                    type="button"
                  >
                    {justInsertedToken === token ? `${token} ✓` : token}
                  </button>
                ) : null}
                <span className="pointer-events-none absolute right-1.5 bottom-1.5 rounded-md bg-black/65 px-1.5 py-0.5 font-medium text-[10px] text-white backdrop-blur-xs">
                  {formatSeconds(clip.seconds)}s
                </span>
                {onRemoveVideo ? (
                  <button
                    aria-label={`${copy.remove} ${token}`}
                    className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-xs transition-colors hover:bg-destructive disabled:opacity-40"
                    disabled={disabled}
                    onClick={() => onRemoveVideo(clip.id, index)}
                    title={copy.remove}
                    type="button"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : null}
                {clip.uploading ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-background/75 text-foreground backdrop-blur-[2px]">
                    <BerryonLoader size="inline" />
                    <span className="font-medium text-[10px]">{copy.uploading}</span>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}

      {/* Audio reference clips list */}
      {audios.length > 0 ? (
        <div className="grid gap-1.5" data-testid={`${testId}-audio-list`}>
          {audios.map((clip, index) => {
            const token = clip.mentionToken ?? `@audio${index + 1}`;
            const isPlaying = playingAudioId === clip.id;
            return (
              <div
                className="flex items-center gap-2 rounded-xl border border-border/80 bg-background/85 px-2.5 py-2 text-xs"
                key={clip.id}
              >
                <button
                  aria-label={isPlaying ? copy.pauseAudio : copy.playAudio}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted text-foreground transition-colors hover:bg-primary hover:text-primary-foreground disabled:opacity-40"
                  disabled={Boolean(clip.uploading)}
                  onClick={() => toggleAudioPreview(clip)}
                  type="button"
                >
                  {renderAudioButtonIcon(Boolean(clip.uploading), isPlaying)}
                </button>
                {onInsertMention ? (
                  <button
                    className={`shrink-0 rounded-md px-1.5 py-0.5 font-medium text-[11px] transition-colors ${
                      justInsertedToken === token
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-foreground hover:bg-primary hover:text-primary-foreground"
                    }`}
                    data-testid={`${testId}-mention-${token}`}
                    disabled={disabled || Boolean(clip.uploading)}
                    onClick={() => handleMentionClick(token)}
                    title={copy.insertMentionHint}
                    type="button"
                  >
                    {justInsertedToken === token ? `${token} ✓` : token}
                  </button>
                ) : (
                  <Waveform className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                )}
                <span className="min-w-0 flex-1 truncate text-muted-foreground">
                  {clip.name || token}
                </span>
                <span className="shrink-0 font-medium text-[11px] text-muted-foreground">
                  {formatSeconds(clip.seconds)}s
                </span>
                {onRemoveAudio ? (
                  <button
                    aria-label={`${copy.remove} ${token}`}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive disabled:opacity-40"
                    disabled={disabled}
                    onClick={() => {
                      if (isPlaying) stopAudio();
                      onRemoveAudio(clip.id, index);
                    }}
                    title={copy.remove}
                    type="button"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}

      {onInsertMention && totalCount > 0 ? (
        <p className="text-[11px] text-muted-foreground leading-4">{copy.insertMentionHint}</p>
      ) : null}

      {videoBudgetExceeded || audioBudgetExceeded ? (
        <p className="text-destructive text-xs leading-5" role="alert">
          {copy.budgetExceeded}
        </p>
      ) : null}

      {combinedError ? (
        <p className="text-destructive text-xs leading-5" role="alert">
          {combinedError}
        </p>
      ) : null}
    </section>
  );
}

function renderAudioButtonIcon(uploading: boolean, playing: boolean) {
  if (uploading) return <BerryonLoader size="inline" />;
  if (playing) return <Pause className="h-3.5 w-3.5" weight="fill" />;
  return <Play className="h-3.5 w-3.5" weight="fill" />;
}

function sumSeconds(clips: readonly PublicReferenceClipItem[]): number {
  return clips.reduce(
    (total, clip) => total + (Number.isFinite(clip.seconds) ? clip.seconds : 0),
    0,
  );
}

function formatSeconds(seconds: number): string {
  const rounded = Math.round(seconds * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}
