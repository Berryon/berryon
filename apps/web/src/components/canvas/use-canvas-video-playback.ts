import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import {
  initialNodeFlowVideoControlState,
  reduceNodeFlowVideoControl,
} from "@/lib/node-flow-video-controls";
import type { CanvasPlaybackSnapshot, CanvasPlayerHandle } from "./canvas-media-session";

export function useCanvasVideoPlayback({
  initialPlayback,
  durationHint = 0,
  autoPlay = false,
  onPlaybackChange,
  onStartPlaying,
}: {
  initialPlayback?: CanvasPlaybackSnapshot;
  durationHint?: number;
  autoPlay?: boolean;
  onPlaybackChange?: (state: CanvasPlaybackSnapshot) => void;
  onStartPlaying?: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const initial = useRef(
    initialPlayback ?? {
      ...initialNodeFlowVideoControlState(),
      duration: durationHint,
      playing: autoPlay,
    },
  );
  const [state, dispatch] = useReducer(reduceNodeFlowVideoControl, initial.current);
  const stateRef = useRef(state);
  stateRef.current = state;
  const callbacks = useRef({ onPlaybackChange, onStartPlaying });
  callbacks.current = { onPlaybackChange, onStartPlaying };
  const pending = useRef<CanvasPlaybackSnapshot | null>(initial.current);
  const wantsPlay = useRef(false);
  const generation = useRef(0);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");

  const read = useCallback((): CanvasPlaybackSnapshot => {
    const video = videoRef.current;
    if (!video || pending.current) return { ...(pending.current ?? stateRef.current) };
    return {
      currentTime: video.currentTime,
      duration: Number.isFinite(video.duration) ? video.duration : stateRef.current.duration,
      muted: video.muted,
      volume: video.volume,
      playing: !video.paused && !video.ended,
    };
  }, []);
  const publish = useCallback(() => callbacks.current.onPlaybackChange?.(read()), [read]);
  const pause = useCallback(() => {
    generation.current++;
    wantsPlay.current = false;
    if (pending.current) pending.current = { ...pending.current, playing: false };
    videoRef.current?.pause();
    dispatch({ type: "pause" });
  }, []);
  const play = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (pending.current) pending.current = { ...pending.current, playing: true };
    wantsPlay.current = true;
    const request = ++generation.current;
    callbacks.current.onStartPlaying?.();
    dispatch({ type: "play" });
    void Promise.resolve(video.play()).catch(() => {
      if (generation.current !== request) return;
      wantsPlay.current = false;
      if (pending.current) pending.current = { ...pending.current, playing: false };
      dispatch({ type: "pause" });
      publish();
    });
  }, [publish]);
  const restore = useCallback(
    (snapshot: CanvasPlaybackSnapshot) => {
      pause();
      pending.current = { ...snapshot };
      dispatch({ type: "time", currentTime: snapshot.currentTime, duration: snapshot.duration });
      dispatch({ type: "setVolume", volume: snapshot.volume });
      dispatch({ type: "setMuted", muted: snapshot.muted });
      const video = videoRef.current;
      if (!video) return;
      video.volume = Math.max(0, Math.min(1, snapshot.volume));
      video.muted = snapshot.muted;
      if (video.readyState < 1) return;
      const duration = Number.isFinite(video.duration) ? video.duration : snapshot.duration;
      video.currentTime = Math.min(Math.max(0, snapshot.currentTime), Math.max(0, duration));
      pending.current = null;
      if (snapshot.playing) play();
    },
    [pause, play],
  );
  const handle = useMemo<CanvasPlayerHandle>(
    () => ({ read, pause, restore }),
    [read, pause, restore],
  );

  useEffect(() => {
    const video = videoRef.current;
    if (video && video.readyState >= 1 && pending.current) restore(pending.current);
    return () => {
      generation.current++;
      wantsPlay.current = false;
      video?.pause();
    };
  }, [restore]);
  useEffect(() => {
    const video = videoRef.current;
    if (video) {
      video.muted = state.muted;
      video.volume = state.volume;
    }
  }, [state.muted, state.volume]);

  const metadata = (video: HTMLVideoElement) => {
    const saved = pending.current;
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    if (saved) {
      // loadedmetadata can be dispatched by a test without changing readyState.
      video.volume = saved.volume;
      video.muted = saved.muted;
      video.currentTime = Math.min(Math.max(0, saved.currentTime), duration);
      pending.current = null;
      dispatch({ type: "setVolume", volume: saved.volume });
      dispatch({ type: "setMuted", muted: saved.muted });
      if (saved.playing) play();
    }
    dispatch({ type: "time", currentTime: video.currentTime, duration });
    publish();
  };
  const seek = (time: number) => {
    const next = reduceNodeFlowVideoControl(stateRef.current, { type: "seekTo", time });
    if (videoRef.current) videoRef.current.currentTime = next.currentTime;
    if (pending.current) pending.current = { ...pending.current, currentTime: next.currentTime };
    dispatch({ type: "seekTo", time });
    publish();
  };
  return {
    videoRef,
    state,
    dispatch: (action: Parameters<typeof reduceNodeFlowVideoControl>[1]) => {
      if (pending.current && (action.type === "setMuted" || action.type === "setVolume")) {
        pending.current = reduceNodeFlowVideoControl(pending.current, action);
      }
      dispatch(action);
    },
    status,
    setStatus,
    handle,
    metadata,
    seek,
    publish,
    toggle: () => {
      if (status !== "failed") {
        if (wantsPlay.current) pause();
        else play();
      }
    },
    onPlay: () => {
      if (!wantsPlay.current) {
        videoRef.current?.pause();
        return;
      }
      dispatch({ type: "play" });
      publish();
    },
    onPause: () => {
      // A delayed pause event from the handoff must not cancel a newer play request.
      if (videoRef.current && !videoRef.current.paused) return;
      wantsPlay.current = false;
      dispatch({ type: "pause" });
      publish();
    },
    retry: () => {
      pause();
      pending.current = { ...stateRef.current, playing: false };
      setStatus("loading");
      videoRef.current?.load();
    },
  };
}
