import { useCallback, useEffect, useState } from "react";
import { LogoIcon } from "@/components/common/logo";
import { type HomeDemoLocale, homeDemoCopy } from "../../../../data/locales/home-demo";
import { type FilmCaption, homeFilmCopy } from "../../../../data/locales/home-film";
import HomeDemoStage from "../HomeDemoStage";
import { progress, typed } from "../home-demo-script";
import {
  CAPTIONS,
  type CaptionPlace,
  cueAt,
  demoTimeAt,
  END_CARD,
  FILM_DURATION,
  FILM_SIZE,
  INTRO,
  shotAt,
  TERMINAL,
} from "./home-film-script";

const STAGE = { width: 1280, height: 760 } as const;

/** The real self-host commands from the README quickstart, then compose's own output. */
const TERMINAL_COMMANDS = [
  "cp .env.selfhost.example .env.selfhost",
  "docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost up -d --build",
];
const TERMINAL_OUTPUT = [
  " ✔ Container berryon-postgres-1  Healthy",
  " ✔ Container berryon-api-1       Started",
  " ✔ Container berryon-worker-1    Started",
  " ✔ Container berryon-web-1       Started",
];
const TERMINAL_KEYS = ["APIMART_API_KEY=sk-••••••••••••", "OPENAI_API_KEY=sk-••••••••••••"];

/** Film time: frozen at `at` for review, otherwise the capture script's virtual clock. */
function useFilmClock(at: number | undefined, ready: boolean) {
  const [f, setF] = useState(at ?? 0);
  useEffect(() => {
    if (at !== undefined) {
      setF(at);
      return;
    }
    if (!ready) return;
    let raf = 0;
    const tick = () => {
      if (window.__virtualTime?.isRunning()) {
        setF(Math.min(performance.now(), FILM_DURATION));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [at, ready]);
  return f;
}

function Lines({ caption, className }: { caption: FilmCaption; className?: string }) {
  return (
    <span className={className}>
      <span className="block">{caption[0]}</span>
      {caption[1] ? <em className="block">{caption[1]}</em> : null}
    </span>
  );
}

/** Soft focus-pull entrance and exit shared by every on-screen line. */
function cueStyle(k: number, phase: "in" | "hold" | "out") {
  const offset = phase === "in" ? 28 : -18;
  return {
    opacity: k,
    filter: `blur(${(1 - k) * 12}px)`,
    transform: `translateY(${(1 - k) * offset}px)`,
  };
}

const PLACE_CLASS: Record<CaptionPlace, string> = {
  left: "top-1/2 left-[120px] w-[620px] -translate-y-1/2 text-left",
  right: "top-1/2 right-[120px] w-[620px] -translate-y-1/2 text-left",
  top: "top-[64px] left-1/2 w-[1400px] -translate-x-1/2 text-center",
  center: "top-1/2 left-1/2 w-[1400px] -translate-x-1/2 -translate-y-1/2 text-center",
};

function Terminal({ f, title }: { f: number; title: string }) {
  const cue = cueAt(f, TERMINAL.from, TERMINAL.to);
  if (!cue.visible) return null;
  const typedSpan = TERMINAL.typeTo - TERMINAL.typeFrom;
  const commandSpan = typedSpan * 0.72;
  const total = TERMINAL_COMMANDS.join("").length;
  let cursor = TERMINAL.typeFrom;
  const commands = TERMINAL_COMMANDS.map((command) => {
    const span = (commandSpan * command.length) / total;
    const text = typed(command, f, cursor, cursor + span);
    cursor += span + 120;
    return text;
  });
  const outputStart = TERMINAL.typeFrom + commandSpan + 400;
  const outputCount = Math.floor(
    TERMINAL_OUTPUT.length * progress(f, outputStart, TERMINAL.typeTo),
  );
  return (
    <div
      className="absolute top-1/2 right-[150px] w-[900px] -translate-y-1/2 overflow-hidden rounded-[18px] border border-white/10 bg-[#0e0e11] font-mono text-[19px] leading-[1.7] text-[#e6e3dc] shadow-[0_50px_120px_rgba(20,16,8,0.45)]"
      style={cueStyle(cue.k, cue.phase)}
    >
      <div className="flex h-11 items-center gap-2 border-white/10 border-b px-4 text-[13px] text-white/50">
        <span className="size-3 rounded-full bg-white/15" />
        <span className="size-3 rounded-full bg-white/15" />
        <span className="size-3 rounded-full bg-white/15" />
        <span className="ml-3">{title}</span>
      </div>
      <div className="space-y-1 px-6 py-5">
        {TERMINAL_KEYS.map((line) => (
          <div key={line} className="text-white/45">
            {line}
          </div>
        ))}
        {commands.map((text, index) =>
          text || index === 0 ? (
            <div key={TERMINAL_COMMANDS[index]} className="break-all">
              <span className="text-[hsl(56_96%_80%)]">$ </span>
              {text}
            </div>
          ) : null,
        )}
        {TERMINAL_OUTPUT.slice(0, outputCount).map((line) => (
          <div key={line} className="whitespace-pre text-[#9fe3a8]">
            {line}
          </div>
        ))}
      </div>
    </div>
  );
}

export interface HomeFilmProps {
  locale: HomeDemoLocale;
  /** Hold one film moment (ms) for review. */
  at?: number;
}

/**
 * "Introducing Berryon": the homepage demo shot as a film. Rendered frame by frame by
 * scripts/home-demo/render-film.mjs; never shipped to visitors as a live component.
 */
export function HomeFilm({ locale, at }: HomeFilmProps) {
  const copy = homeFilmCopy[locale];
  const demoCopy = homeDemoCopy[locale];
  const [ready, setReady] = useState(false);
  const f = useFilmClock(at, ready);
  const shot = shotAt(f);

  const handleReady = useCallback(() => {
    setReady(true);
    window.__homeDemoReady = true;
  }, []);

  const lead = cueAt(f, INTRO.lead.from, INTRO.lead.to);
  const target = cueAt(f, INTRO.target.from, INTRO.target.to);
  const logo = cueAt(f, INTRO.logo.from, INTRO.logo.to);
  const end = cueAt(f, END_CARD.from, END_CARD.to + 1000);

  return (
    <div
      className="marketing-light relative overflow-hidden bg-[radial-gradient(120%_90%_at_50%_0%,#f3e2bd_0%,#f6f3ee_52%,#ebeef3_100%)] text-[#191714]"
      style={{ width: FILM_SIZE.width, height: FILM_SIZE.height }}
    >
      <div
        className="absolute top-1/2 left-1/2"
        style={{
          width: STAGE.width,
          height: STAGE.height,
          marginLeft: -STAGE.width / 2,
          marginTop: -STAGE.height / 2,
          transform: `translate(${shot.x}px, ${shot.y}px) perspective(2200px) rotateX(${shot.tilt}deg) scale(${shot.scale})`,
          filter: shot.blur > 0.05 ? `blur(${shot.blur}px)` : undefined,
          opacity: shot.presence,
        }}
      >
        <div className="size-full rounded-[18px] shadow-[0_50px_140px_rgba(20,16,8,0.38)]">
          <HomeDemoStage copy={demoCopy} t={demoTimeAt(f)} onReady={handleReady} />
        </div>
      </div>

      {lead.visible ? (
        <div className="absolute top-[300px] left-1/2 w-[1600px] -translate-x-1/2 text-center">
          <p className="font-serif text-[64px] leading-none" style={cueStyle(lead.k, lead.phase)}>
            {copy.intro}
          </p>
          {target.visible ? (
            <p
              className="mt-8 font-serif text-[200px] italic leading-none"
              style={cueStyle(target.k, target.phase)}
            >
              {copy.introTarget}
            </p>
          ) : null}
        </div>
      ) : null}

      {logo.visible ? (
        <div
          className="absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-6"
          style={cueStyle(logo.k, logo.phase)}
        >
          <LogoIcon className="h-24 w-24" />
          <span className="font-semibold text-[96px] tracking-tight">Berryon</span>
        </div>
      ) : null}

      {CAPTIONS.map((cue) => {
        const state = cueAt(f, cue.from, cue.to);
        if (!state.visible) return null;
        return (
          <div
            key={cue.id}
            className={`absolute font-serif text-[96px] leading-[1.02] ${PLACE_CLASS[cue.place]}`}
          >
            <div style={cueStyle(state.k, state.phase)}>
              <Lines caption={copy[cue.id]} />
            </div>
          </div>
        );
      })}

      <Terminal f={f} title={copy.terminalTitle} />

      {end.visible ? (
        <div
          className="absolute top-1/2 left-1/2 flex w-[1600px] -translate-x-1/2 -translate-y-1/2 flex-col items-center text-center"
          style={cueStyle(end.k, end.phase)}
        >
          <div className="flex items-center gap-4">
            <LogoIcon className="h-14 w-14" />
            <span className="font-semibold text-[52px] tracking-tight">Berryon</span>
          </div>
          <Lines caption={copy.endTitle} className="mt-10 font-serif text-[120px] leading-[1.02]" />
          <div className="mt-14 flex items-center gap-4 text-[30px]">
            <span className="rounded-full bg-[#191714] px-7 py-3 text-[#f6f3ee]">
              github.com/Berryon/berryon
            </span>
            <span className="rounded-full border border-[#191714]/20 px-7 py-3">berryon.ai</span>
          </div>
          <p className="mt-8 text-[24px] text-[#191714]/55">{copy.endLicense}</p>
        </div>
      ) : null}
    </div>
  );
}
