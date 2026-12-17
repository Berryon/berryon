import {
  ArrowLeftIcon,
  ArrowRightIcon,
  DownloadSimpleIcon,
  FileVideoIcon,
  MicrophoneIcon,
  TrashIcon,
  VideoCameraIcon,
} from "@phosphor-icons/react";
import {
  Background,
  Controls,
  Handle,
  type Node,
  type NodeProps,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from "@xyflow/react";
import { demoCopy } from "./copy";
import "@xyflow/react/dist/style.css";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { exportNodeFlowTimelineFilm } from "@/lib/node-flow-film-export";
import { loadVoiceover } from "@/lib/node-flow-film-export-audio";
import { Actions } from "./actions";
import {
  captionFor,
  clipUrl,
  connect,
  type Film,
  filmPlan,
  move,
  type Shot,
  starter,
} from "./film";
import { download, useDraft } from "./local";

function useFileUrl(file?: File) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!file) {
      setUrl("");
      return;
    }
    const object = URL.createObjectURL(file);
    setUrl(object);
    return () => URL.revokeObjectURL(object);
  }, [file]);
  return url;
}

type CaptionNode = Node<
  { label: string; number: number; text: string; edit: (text: string) => void },
  "caption"
>;
type ClipNode = Node<{ shot: Shot; caption: string; active: boolean; select: () => void }, "clip">;
type DemoNode = CaptionNode | ClipNode;

function Caption({ data }: NodeProps<CaptionNode>) {
  const name = `${data.label} ${data.number}`;
  return (
    <div className="demo-node demo-caption">
      <strong>{name}</strong>
      <textarea
        maxLength={300}
        className="nodrag nowheel"
        aria-label={name}
        value={data.text}
        onChange={(e) => data.edit(e.target.value)}
      />
      <Handle type="source" position={Position.Right} />
    </div>
  );
}

function Clip({ data: { shot, caption, active, select } }: NodeProps<ClipNode>) {
  const url = useFileUrl(typeof shot.clip === "number" ? undefined : shot.clip);
  return (
    <div className="demo-node demo-clip" data-current={active}>
      <Handle type="target" position={Position.Left} />
      <strong>
        <VideoCameraIcon />
        {shot.title}
        <small>{(shot.end - shot.start).toFixed(1)}s</small>
      </strong>
      <video
        key={url}
        aria-label={shot.title}
        onPlay={select}
        className="nodrag"
        playsInline
        controls
        preload="auto"
        src={typeof shot.clip === "number" ? clipUrl(shot.clip) : url || undefined}
        onLoadedMetadata={(e) => {
          e.currentTarget.currentTime = shot.start;
        }}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          if (!v.paused && v.currentTime >= shot.end) {
            v.pause();
            v.currentTime = shot.start;
          }
        }}
        onPlaying={(e) => {
          if (e.currentTarget.currentTime < shot.start) e.currentTarget.currentTime = shot.start;
        }}
      >
        <track kind="captions" />
      </video>
      <div className="demo-subtitle">{caption}</div>
    </div>
  );
}
const nodeTypes = { caption: Caption, clip: Clip };

async function clipDuration(file: File) {
  const video = document.createElement("video");
  const src = URL.createObjectURL(file);
  try {
    return await new Promise<number>((resolve, reject) => {
      video.onloadedmetadata = () =>
        Number.isFinite(video.duration) && video.duration >= 0.2
          ? resolve(video.duration)
          : reject();
      video.onerror = () => reject();
      video.src = src;
    });
  } finally {
    URL.revokeObjectURL(src);
  }
}

function Workspace({
  zh,
  initial,
  temporary,
  saving,
  save,
}: {
  zh: boolean;
  initial: Film;
  temporary: boolean;
  saving: boolean;
  save: (f: Film) => void;
}) {
  const copy = demoCopy(zh);
  const [film, setFilm] = useState(initial);
  const [selected, select] = useState(initial.shots[0].id);
  const [progress, setProgress] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ blob: Blob; name: string }>();
  const { fitView } = useReactFlow();
  useEffect(() => {
    const resize = () => requestAnimationFrame(() => void fitView({ padding: 0.16, maxZoom: 1.3 }));
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [fitView]);
  const file = useRef<HTMLInputElement>(null);
  const voice = useRef<HTMLInputElement>(null);
  const current = useRef(film);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const busy = loading || progress !== null;
  const shot = film.shots.find((s) => s.id === selected) ?? film.shots[0];
  const index = film.shots.indexOf(shot);
  const recording = useFileUrl(shot.voice);
  function edit(next: Film) {
    if (!mounted.current) return;
    current.current = next;
    setFilm(next);
    save(next);
    setResult(undefined);
  }
  function patch(data: Partial<Shot>) {
    const latest = current.current;
    edit({ ...latest, shots: latest.shots.map((s) => (s.id === shot.id ? { ...s, ...data } : s)) });
  }
  function fit() {
    requestAnimationFrame(() => void fitView({ padding: 0.16, maxZoom: 1.3 }));
  }
  async function addMedia(media: File, isVoice: boolean) {
    setLoading(true);
    try {
      if (isVoice) {
        const object = URL.createObjectURL(media);
        try {
          if (!(await loadVoiceover(object))) throw Error();
        } finally {
          URL.revokeObjectURL(object);
        }
        patch({ voice: media });
      } else {
        const duration = await clipDuration(media);
        const latest = current.current;
        const y = Math.max(...latest.shots.map((s) => s.position.y)) + 263;
        const id = crypto.randomUUID();
        const source = crypto.randomUUID();
        edit({
          ...latest,
          captions: [...latest.captions, { id: source, position: { x: 0, y: y + 38 }, text: "" }],
          shots: [
            ...latest.shots,
            {
              id,
              source,
              title: media.name,
              position: { x: 402, y },
              clip: media,
              duration,
              start: 0,
              end: duration,
              prompt: "",
            },
          ],
        });
        select(id);
        fit();
      }
    } catch {
      toast.error(copy.mediaError);
    } finally {
      setLoading(false);
    }
  }
  async function render() {
    const urls: string[] = [];
    setProgress(0);
    setResult(undefined);
    try {
      const plan = filmPlan(film, (file) => {
        const url = URL.createObjectURL(file);
        urls.push(url);
        return url;
      });
      const output = await exportNodeFlowTimelineFilm(plan, (p) =>
        setProgress(Math.round((100 * p.completedSeconds) / (p.totalSeconds || 1))),
      );
      if (mounted.current && current.current === film)
        setResult({
          blob: output.blob,
          name: output.mimeType.includes("mp4") ? "Orbit.mp4" : "Orbit.webm",
        });
    } catch {
      if (mounted.current) toast.error(copy.filmError);
    } finally {
      for (const url of urls) URL.revokeObjectURL(url);
      setProgress(null);
    }
  }
  const nodes: DemoNode[] = [
    ...film.captions.map(
      (c, i): CaptionNode => ({
        id: c.id,
        position: c.position,
        type: "caption",
        data: {
          label: copy.caption,
          number: i + 1,
          text: c.text,
          edit: (text) =>
            edit({
              ...film,
              captions: film.captions.map((a) => (a.id === c.id ? { ...a, text } : a)),
            }),
        },
      }),
    ),
    ...film.shots.map(
      (s): ClipNode => ({
        id: s.id,
        position: s.position,
        type: "clip",
        data: {
          shot: s,
          caption: captionFor(film, s),
          active: shot.id === s.id,
          select: () => select(s.id),
        },
      }),
    ),
  ];
  const edges = film.shots.flatMap((s) =>
    s.source
      ? [{ id: s.id, source: s.source, target: s.id, style: { stroke: "#a29aff", strokeWidth: 2 } }]
      : [],
  );
  return (
    <>
      <div className="demo-bar">
        <div>
          <strong>{copy.film}</strong>
          <small>{film.shots.reduce((n, s) => n + s.end - s.start, 0).toFixed(1)}s</small>
        </div>
        <Actions
          zh={zh}
          temporary={temporary}
          saving={saving}
          disabled={busy}
          reset={() => {
            edit(starter(zh));
            select("one");
            fit();
          }}
        >
          {result ? (
            <button
              type="button"
              className="demo-primary"
              onClick={() => download(result.blob, result.name)}
            >
              <DownloadSimpleIcon />
              {copy.download} {result.name.split(".")[1].toUpperCase()}
            </button>
          ) : (
            <button type="button" className="demo-primary" onClick={render} disabled={busy}>
              <DownloadSimpleIcon />
              {progress === null ? copy.exportFilm : `${progress}%`}
            </button>
          )}
        </Actions>
      </div>
      <div className="demo-graph" inert={busy}>
        <ReactFlow<DemoNode>
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.16, maxZoom: 1.3 }}
          minZoom={0.15}
          colorMode="dark"
          deleteKeyCode={null}
          onNodeClick={(_, n) => {
            if (n.type === "clip") select(n.id);
          }}
          onNodesChange={(changes) => {
            const positions = new Map<string, { x: number; y: number }>();
            for (const c of changes)
              if (c.type === "position" && c.position) positions.set(c.id, c.position);
            if (positions.size) {
              const update = <T extends { id: string; position: { x: number; y: number } }>(
                item: T,
              ) => ({ ...item, position: positions.get(item.id) ?? item.position });
              const latest = current.current;
              const next = {
                ...latest,
                shots: latest.shots.map(update),
                captions: latest.captions.map(update),
              };
              current.current = next;
              setFilm(next);
              if (changes.some((c) => c.type === "position" && !c.dragging)) save(next);
            }
          }}
          onConnect={(c) => {
            edit(connect(current.current, c.source, c.target));
            select(c.target);
          }}
          onEdgeDoubleClick={(_, e) => edit(connect(current.current, null, e.target))}
        >
          <Background gap={22} color="#3a3b42" />
          <Controls showInteractive={false} fitViewOptions={{ padding: 0.16, maxZoom: 1.3 }} />
        </ReactFlow>
        <p className="demo-note">{copy.videoHelp}</p>
      </div>
      <fieldset disabled={busy} className="demo-cut">
        <div className="demo-strip">
          <strong>{copy.timeline}</strong>
          {film.shots.map((s, i) => (
            <button
              type="button"
              key={s.id}
              aria-pressed={s.id === shot.id}
              onClick={() => select(s.id)}
            >
              <span>{i + 1}</span>
              {s.title}
            </button>
          ))}
          <button type="button" onClick={() => file.current?.click()}>
            <FileVideoIcon />
            {copy.addClip}
          </button>
          <input
            type="file"
            ref={file}
            hidden
            accept="video/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void addMedia(f, false);
            }}
          />
        </div>
        <div className="demo-options">
          <button
            type="button"
            disabled={index === 0}
            aria-label={copy.earlier}
            onClick={() => edit(move(film, shot.id, -1))}
          >
            <ArrowLeftIcon />
          </button>
          <button
            type="button"
            disabled={index === film.shots.length - 1}
            aria-label={copy.later}
            onClick={() => edit(move(film, shot.id, 1))}
          >
            <ArrowRightIcon />
          </button>
          <button
            type="button"
            aria-label={copy.removeClip}
            disabled={film.shots.length === 1}
            onClick={() => {
              const shots = film.shots.filter((s) => s.id !== shot.id);
              const captions = film.captions.filter(
                (c) => c.id !== shot.source || c.text || shots.some((s) => s.source === c.id),
              );
              edit({ ...film, shots, captions });
              select(shots[Math.min(index, shots.length - 1)].id);
              fit();
            }}
          >
            <TrashIcon />
          </button>
          <label>
            {copy.caption}
            <select
              value={shot.source ?? ""}
              onChange={(e) => edit(connect(film, e.target.value || null, shot.id))}
            >
              <option value="">{copy.none}</option>
              {film.captions.map((c, i) => (
                <option key={c.id} value={c.id}>
                  {i + 1}
                </option>
              ))}
            </select>
          </label>
          <label>
            {copy.trimIn}
            <input
              type="range"
              min={0}
              max={shot.end - 0.2}
              step={0.1}
              value={shot.start}
              onChange={(e) => patch({ start: +e.target.value })}
            />
            {shot.start.toFixed(1)}s
          </label>
          <label>
            {copy.trimOut}
            <input
              type="range"
              min={shot.start + 0.2}
              max={shot.duration}
              step={0.1}
              value={shot.end}
              onChange={(e) => patch({ end: +e.target.value })}
            />
            {shot.end.toFixed(1)}s
          </label>
          <button type="button" onClick={() => voice.current?.click()}>
            <MicrophoneIcon />
            {shot.voice?.name ?? copy.voiceover}
          </button>
          <input
            ref={voice}
            hidden
            type="file"
            accept="audio/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void addMedia(f, true);
            }}
          />
          {shot.voice && (
            <>
              <audio controls src={recording || undefined}>
                <track kind="captions" />
              </audio>
              <button
                type="button"
                aria-label={copy.removeVoice}
                onClick={() => patch({ voice: undefined })}
              >
                <TrashIcon />
              </button>
            </>
          )}
          <label>
            {copy.music}
            <select
              value={film.music}
              onChange={(e) => edit({ ...film, music: e.target.value as Film["music"] })}
            >
              <option value="none">{copy.none}</option>
              <option value="night-air">Night air</option>
              <option value="soft-pulse">Soft pulse</option>
              <option value="rain-ambient">{copy.rain}</option>
            </select>
          </label>
          <label>
            {copy.quality}
            <select
              value={film.quality}
              onChange={(e) => edit({ ...film, quality: e.target.value as Film["quality"] })}
            >
              <option>720p</option>
              <option>1080p</option>
            </select>
          </label>
        </div>
        <label className="demo-prompt">
          {copy.prompt}
          <input value={shot.prompt} onChange={(e) => patch({ prompt: e.target.value })} />
          <span>{copy.promptHint}</span>
        </label>
      </fieldset>
    </>
  );
}
export default function Video({ zh }: { zh: boolean }) {
  const { draft, temporary, save, saving } = useDraft<Film>("video");
  if (!draft) return null;
  return (
    <ReactFlowProvider>
      <Workspace
        initial={draft.value ?? starter(zh)}
        temporary={temporary}
        saving={saving}
        save={save}
        zh={zh}
      />
    </ReactFlowProvider>
  );
}
