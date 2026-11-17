import type { TLAssetId, TLShapeId } from "tldraw";
import { initialNodeFlowVideoControlState } from "@/lib/node-flow-video-controls";
import type { NodeFlowVideoControlState } from "@/lib/node-flow-video-controls-types";

export type CanvasPlaybackSnapshot = NodeFlowVideoControlState;
export interface CanvasMediaTarget {
  shapeId: TLShapeId;
  assetId: TLAssetId | null;
  /** Canonical asset URL, independent of tldraw's resolution / zoom. */
  src: string;
  kind: "image" | "video";
  label: string;
  poster?: string | null;
  durationHint?: number;
}
export interface CanvasPlayerHandle {
  read: () => CanvasPlaybackSnapshot;
  pause: () => void;
  restore: (snapshot: CanvasPlaybackSnapshot) => void;
}
export interface CanvasMediaSession {
  register: (target: CanvasMediaTarget, player: CanvasPlayerHandle) => () => void;
  pauseOthers: (target: CanvasMediaTarget) => void;
  togglePlayback: (target: CanvasMediaTarget) => void;
  beginPreview: (target: CanvasMediaTarget) => CanvasPlaybackSnapshot;
  endPreview: (target: CanvasMediaTarget, snapshot: CanvasPlaybackSnapshot) => void;
  forget: (shapeId: TLShapeId) => void;
  clear: () => void;
}
export function sameCanvasMedia(a: CanvasMediaTarget, b: CanvasMediaTarget) {
  return a.shapeId === b.shapeId && a.assetId === b.assetId && a.src === b.src;
}

interface Entry {
  target: CanvasMediaTarget;
  snapshot: CanvasPlaybackSnapshot;
  player?: CanvasPlayerHandle;
}

/** Playback belongs to one mounted canvas, never the persisted document. */
export function createCanvasMediaSession(): CanvasMediaSession {
  const entries = new Map<TLShapeId, Entry>();
  const stop = (entry: Entry) => {
    if (entry.player) {
      entry.snapshot = { ...entry.player.read(), playing: false };
      entry.player.pause();
    }
  };
  return {
    register(target, player) {
      const previous = entries.get(target.shapeId);
      const retained = previous && sameCanvasMedia(previous.target, target);
      if (previous?.player && previous.player !== player) stop(previous);
      const entry: Entry = {
        target,
        snapshot: retained ? previous.snapshot : player.read(),
        player,
      };
      entries.set(target.shapeId, entry);
      if (retained) player.restore({ ...entry.snapshot, playing: false });
      return () => {
        if (entries.get(target.shapeId) !== entry) return;
        stop(entry);
        entry.player = undefined;
      };
    },
    pauseOthers(target) {
      for (const entry of entries.values()) {
        if (!sameCanvasMedia(entry.target, target)) stop(entry);
      }
    },
    togglePlayback(target) {
      const entry = entries.get(target.shapeId);
      if (!entry?.player || !sameCanvasMedia(entry.target, target)) return;
      const snapshot = entry.player.read();
      if (snapshot.playing) stop(entry);
      else {
        for (const other of entries.values()) if (other !== entry) stop(other);
        entry.player.restore({ ...snapshot, playing: true });
      }
    },
    beginPreview(target) {
      let entry = entries.get(target.shapeId);
      if (!entry || !sameCanvasMedia(entry.target, target)) {
        if (entry) stop(entry);
        entry = {
          target,
          snapshot: { ...initialNodeFlowVideoControlState(), duration: target.durationHint ?? 0 },
        };
        entries.set(target.shapeId, entry);
      }
      const snapshot = { ...(entry.player?.read() ?? entry.snapshot) };
      for (const item of entries.values()) stop(item);
      return snapshot;
    },
    endPreview(target, snapshot) {
      const entry = entries.get(target.shapeId);
      if (!entry || !sameCanvasMedia(entry.target, target)) return;
      entry.snapshot = { ...snapshot, playing: false };
      entry.player?.restore(entry.snapshot);
    },
    forget(shapeId) {
      const entry = entries.get(shapeId);
      if (entry) stop(entry);
      entries.delete(shapeId);
    },
    clear() {
      for (const entry of entries.values()) stop(entry);
      entries.clear();
    },
  };
}
