import type { SVGProps } from "react";

export function AgentIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M12 3.25v3.1" />
      <path d="M8.4 5.6 7.15 7.1" />
      <path d="m15.6 5.6 1.25 1.5" />
      <path d="M7.15 7.35h9.7c1.45 0 2.62 1.17 2.62 2.62v6.18c0 1.45-1.17 2.62-2.62 2.62h-9.7a2.62 2.62 0 0 1-2.62-2.62V9.97c0-1.45 1.17-2.62 2.62-2.62Z" />
      <path d="M7.8 12.15h.01" />
      <path d="M16.2 12.15h.01" />
      <path d="M9.15 15.1c1.76 1.12 3.94 1.12 5.7 0" />
      <path d="M9.05 18.75v1.4" />
      <path d="M14.95 18.75v1.4" />
      <path d="M4.53 11.15H3.2" />
      <path d="M20.8 11.15h-1.33" />
    </svg>
  );
}
