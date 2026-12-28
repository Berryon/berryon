import { useEffect, useState } from "react";
import { formatNodeFlowVideoTime } from "@/lib/node-flow-video-controls";

export function ElapsedTime({
  startedAt,
  after = 0,
  className,
}: {
  startedAt: string | null;
  after?: number;
  className?: string;
}) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!startedAt) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [startedAt]);
  const elapsed = startedAt ? (now - Date.parse(startedAt)) / 1000 : Number.NaN;
  if (!Number.isFinite(elapsed) || elapsed < after) return null;
  return (
    <time aria-live="off" className={className}>
      {formatNodeFlowVideoTime(elapsed)}
    </time>
  );
}
