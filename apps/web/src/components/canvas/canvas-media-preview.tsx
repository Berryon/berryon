import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  type CanvasMediaSession,
  type CanvasMediaTarget,
  type CanvasPlaybackSnapshot,
  createCanvasMediaSession,
} from "./canvas-media-session";

interface MediaPreview {
  id: number;
  target: CanvasMediaTarget;
  initialPlayback: CanvasPlaybackSnapshot;
  playback: { current: CanvasPlaybackSnapshot };
  opener: HTMLElement | null;
  session: CanvasMediaSession;
}
interface CanvasMediaContextValue {
  session: CanvasMediaSession;
  preview: MediaPreview | null;
  openPreview: (target: CanvasMediaTarget, opener?: HTMLElement | null) => void;
  closePreview: () => void;
  editing: boolean;
  setEditing: (editing: boolean) => void;
}
const CanvasMediaContext = createContext<CanvasMediaContextValue | null>(null);

export function CanvasMediaProvider({
  projectKey,
  children,
}: {
  projectKey?: string;
  children?: ReactNode;
}) {
  const session = useMemo(() => {
    void projectKey;
    return createCanvasMediaSession();
  }, [projectKey]);
  const [preview, setPreview] = useState<MediaPreview | null>(null);
  const [editing, setEditing] = useState(false);
  const current = useRef<MediaPreview | null>(null);
  const sequence = useRef(0);
  useLayoutEffect(
    () => () => {
      session.clear();
      if (current.current?.session === session) current.current = null;
    },
    [session],
  );
  const closePreview = useCallback(() => {
    const previous = current.current;
    current.current = null;
    if (previous) previous.session.endPreview(previous.target, previous.playback.current);
    setPreview(null);
  }, []);
  const openPreview = useCallback(
    (target: CanvasMediaTarget, opener?: HTMLElement | null) => {
      const previous = current.current;
      if (previous) previous.session.endPreview(previous.target, previous.playback.current);
      const initialPlayback = session.beginPreview(target);
      const next: MediaPreview = {
        id: ++sequence.current,
        target,
        initialPlayback,
        session,
        playback: { current: initialPlayback },
        opener:
          opener ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null),
      };
      current.current = next;
      setPreview(next);
    },
    [session],
  );
  const value = useMemo(
    () => ({
      session,
      preview: preview?.session === session ? preview : null,
      openPreview,
      closePreview,
      editing,
      setEditing,
    }),
    [session, preview, openPreview, closePreview, editing],
  );
  return <CanvasMediaContext.Provider value={value}>{children}</CanvasMediaContext.Provider>;
}

export function useCanvasMediaPreview() {
  return useContext(CanvasMediaContext);
}
