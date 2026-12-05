import { type SVGProps, useId } from "react";
import { useAgentStore } from "@/stores/use-agent-store";

interface AgentIconProps extends SVGProps<SVGSVGElement> {
  working?: boolean;
}

const FRAME_PATH =
  "M22.6 20.8C16.8 21.5 11.8 23.3 8.7 27.4c-.8 1.3-1.2 2.8-1.2 4.3v19.1c0 4 3.5 7.1 7.5 6.6l35.7-4.2c3.3-.4 5.8-3.2 5.8-6.6v-14c0-6.7-5.9-11.4-13.5-11.7l-1.7-.1";

const FLOW_PATHS = [
  "M-16 35Q-12 32.6-8 35T0 35T8 35T16 35T24 35T32 35T40 35T48 35T56 35T64 35T72 35T80 35",
  "M-16 43Q-12 40.6-8 43T0 43T8 43T16 43T24 43T32 43T40 43T48 43T56 43T64 43T72 43T80 43",
  "M-16 51Q-12 48.6-8 51T0 51T8 51T16 51T24 51T32 51T40 51T48 51T56 51T64 51T72 51T80 51",
];

const IDLE_PATHS = [
  "M8.2 34.9c7.9 4.7 15.3 2.5 23.1-.1 8.8-2.9 16.8-6.6 25.1-3.2",
  "M7.9 42.5c8.8 4.7 17.1 2.3 25.1-.4 8.3-2.8 15.5-5.2 23.5-2.3",
  "M7.9 50.1c9 4.3 17.4 2.2 25.7-.5 8.2-2.6 15.3-4.6 22.8-2",
];

const WORKING_COLORS = ["#7098C6", "#F2AB67", "#F6D67B"];

export function AgentIcon({ working, ...props }: AgentIconProps) {
  const storeWorking = useAgentStore((state) => state.isWorking);
  const isWorking = working ?? storeWorking;
  const clipId = useId();

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      strokeWidth="3.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-agent-state={isWorking ? "working" : "idle"}
      {...props}
    >
      <defs>
        <clipPath id={clipId}>
          <path d={`${FRAME_PATH}Z`} />
        </clipPath>
      </defs>

      <g data-agent-mark-layer="ribbons" clipPath={`url(#${clipId})`}>
        {(isWorking ? FLOW_PATHS : IDLE_PATHS).map((path, index) => (
          <path
            key={path}
            d={path}
            stroke={isWorking ? WORKING_COLORS[index] : "currentColor"}
            className={isWorking ? "agent-mark-wave-flow" : undefined}
            style={isWorking ? { animationDelay: `${(-5 * index) / 3}s` } : undefined}
          />
        ))}
      </g>

      <path
        data-agent-mark-layer="frame"
        d={FRAME_PATH}
        stroke={isWorking ? "#F9D2A2" : "currentColor"}
      />
      <circle
        data-agent-mark-layer="circle"
        cx="32"
        cy="16"
        r="10.5"
        fill="hsl(var(--popover))"
        stroke={isWorking ? "#7098C6" : "currentColor"}
      />
    </svg>
  );
}
