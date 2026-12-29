import { cn } from "@/lib/utils";

const shapes = {
  admin: (
    <>
      <path
        d="M3.7 5.5Q8 5 12 2q4 3 8.3 3.5V12c0 4-3.2 7.6-8.3 10-5.1-2.4-8.3-6-8.3-10Z"
        fill="currentColor"
        fillOpacity=".14"
      />
      <path d="m8.5 11.7 2.4 2.4 4.8-5" />
    </>
  ),
  assets: (
    <>
      <path
        d="M2 17V6.5a2 2 0 0 1 2-2h5l2 2.5h7a2 2 0 0 1 2 2v1.5"
        fill="currentColor"
        fillOpacity=".14"
      />
      <path
        d="M2 17.5V12a2 2 0 0 1 2-2h16a1.6 1.6 0 0 1 1.6 2l-1.2 6a2.2 2.2 0 0 1-2.2 1.8h-14A2.3 2.3 0 0 1 2 17.5Z"
        fill="currentColor"
        fillOpacity=".36"
      />
    </>
  ),
  balance: (
    <>
      <path d="M20.5 10V8q0-1.5-1.5-1.5H5a2 2 0 1 1 0-4h12M3 4.5v13c0 2 1 3 3 3h13q1.5 0 1.5-1.5v-3" />
      <rect x="14" y="11" width="8" height="5" rx="2" fill="currentColor" fillOpacity=".2" />
      <path d="M17 13.5h.1" />
    </>
  ),
  "brand-kits": (
    <>
      <g transform="rotate(42 12 17)">
        <rect x="8.5" y="2" width="7" height="18.5" rx="2" fill="currentColor" fillOpacity=".35" />
        <path d="M9 8h6" />
      </g>
      <path d="M9 20.5h10q2 0 2-2v-3q0-2-2-2h-2" />
      <rect x="3" y="2.5" width="7.5" height="18" rx="2.2" fill="var(--color-card)" />
      <path
        d="M3 5a2.5 2.5 0 0 1 2.5-2.5H8A2.5 2.5 0 0 1 10.5 5v3H3Z"
        fill="currentColor"
        stroke="none"
        opacity=".65"
      />
      <path d="M3 8h7.5M3 13h7.5M6.75 16.8v.1" />
    </>
  ),
  design: (
    <>
      <g transform="rotate(-13 16 16)">
        <rect x="4" y="4.8" width="22" height="22" rx="5" fill="#cb7049" />
        <rect x="4" y="3.8" width="22" height="21" rx="5" fill="#ffb570" />
        <path d="M5 14V9q0-4 4-4h12q4 0 4 4" stroke="#ffe3b3" fill="none" strokeWidth="1.4" />
      </g>
      <g transform="rotate(6 18 18)">
        <rect x="7.5" y="8" width="21.5" height="20" rx="4.6" fill="#fff0ca" />
        <path
          d="m9 22 5-5q1.4-1.6 3-.1l2.8 2.6 2.8-3q1.6-1.8 3.2 0l1.7 2v4.9q0 3.1-3.1 3.1H12.1Q9 26.5 9 23.4Z"
          fill="#f58a55"
        />
        <path d="m14 26.5 8.6-10q1.6-1.8 3.2 0l1.7 2v4.9q0 3.1-3.1 3.1Z" fill="#d85e46" />
        <circle cx="14" cy="13.5" r="2.3" fill="#ffb047" />
      </g>
    </>
  ),
  down: (
    <>
      <path d="m6 9 6 6 6-6" strokeWidth="2.3" />
    </>
  ),
  explore: (
    <>
      <circle cx="12" cy="12" r="9.4" fill="currentColor" fillOpacity=".12" />
      <path d="m16.5 7.5-2.7 6.3-6.3 2.7 2.7-6.3Z" fill="currentColor" fillOpacity=".5" />
      <path d="m10.2 10.2 3.6 3.6" />
    </>
  ),
  examples: (
    <>
      <path d="M7 3.5h10M5 7h14" />
      <rect
        x="3"
        y="10.5"
        width="18"
        height="10.5"
        rx="2.5"
        fill="currentColor"
        fillOpacity=".14"
      />
      <path d="m10 13.5 5 2.2-5 2.3Z" fill="currentColor" fillOpacity=".5" />
    </>
  ),
  "feature-guide": (
    <>
      <path d="M12 6q-4-3-10-1.5v14Q8 17 12 20q4-3 10-1.5v-14Q16 3 12 6v14" />
      <path d="m5.2 8.5 3.6.5m-3.6 3 3.6.5" />
    </>
  ),
  home: (
    <>
      <path
        fill="currentColor"
        fillOpacity=".18"
        d="M3 10 12 3l9 7v8.6q0 2-2 2h-4.5v-5a2.5 2.5 0 0 0-5 0v5H5q-2 0-2-2Z"
      />
      <path d="m8.5 10 3.5-2.8 3.5 2.8" strokeOpacity=".7" />
    </>
  ),
  moodboards: (
    <>
      <rect x="2.6" y="3" width="8" height="11" rx="2" fill="currentColor" fillOpacity=".3" />
      <rect x="14" y="3" width="7.4" height="5.5" rx="1.7" />
      <rect x="14" y="12" width="7.4" height="9" rx="1.7" fill="currentColor" fillOpacity=".18" />
      <rect x="2.6" y="17.5" width="8" height="3.5" rx="1.3" />
    </>
  ),
  out: (
    <>
      <path d="M6 18 18 6M7 6h11v11" />
    </>
  ),
  plus: (
    <>
      <path strokeWidth="2.4" d="M12 4v16M4 12h16" />
    </>
  ),
  tools: (
    <>
      <path
        d="m4 17.2 9.6-9.6 2.8 2.8L6.8 20a2 2 0 0 1-2.8-2.8Z"
        fill="currentColor"
        fillOpacity=".2"
      />
      <path d="m11.4 9.8 2.8 2.8M17.5 2.5v4m-2-2h4M20 11v3m-1.5-1.5h3M7.5 3.5v3M6 5h3" />
    </>
  ),
  toggle: (
    <>
      <rect x="2.5" y="4" width="19" height="16" rx="3" />
      <path d="M9 4v16M6 8v8" />
    </>
  ),
  video: (
    <>
      <g transform="rotate(-10 16 14)">
        <rect x="2" y="5" width="24" height="20" rx="5" fill="#7076e3" />
        <path d="M3 12V10q0-4 4-4h14q4 0 4 4" fill="none" stroke="#a7bfff" strokeWidth="1.5" />
      </g>
      <g transform="rotate(5 17 18)">
        <rect x="6.5" y="9" width="23" height="19" rx="5" fill="#7661db" />
        <rect x="6.5" y="8" width="23" height="18.7" rx="4.6" fill="#b9b0ff" />
        <path d="M7 14h22v8q0 4.2-4.4 4.2H11.4Q7 26.2 7 22Z" fill="#9186fc" />
        <path d="M8 13h20M11 13l3-4m4 4 3-4m3 4 3-3" stroke="#e9e8ff" strokeWidth="1.7" />
        <path d="M15.1 16.7q0-1.6 1.5-.9l5.1 2.9q1.5.9 0 1.8l-5.1 2.9q-1.5.7-1.5-.9Z" fill="#fff" />
      </g>
    </>
  ),
  "whats-new": (
    <>
      <path
        d="m9.5 4 2.4 7.1L19 13.5l-7.1 2.4L9.5 23l-2.4-7.1L0 13.5l7.1-2.4Z"
        transform="translate(1 -.5) scale(.94)"
        fill="currentColor"
        fillOpacity=".2"
      />
      <path d="M19 1v6m-3-3h6" />
    </>
  ),
};

export type SidebarIconName = keyof typeof shapes;

export function SidebarIcon({ name, className }: { name: SidebarIconName; className?: string }) {
  const artwork = name === "design" || name === "video";
  return (
    <svg
      aria-hidden="true"
      viewBox={artwork ? "0 0 32 32" : "0 0 24 24"}
      fill="none"
      stroke={artwork ? "none" : "currentColor"}
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("size-[19px] shrink-0", className)}
    >
      {shapes[name]}
    </svg>
  );
}
