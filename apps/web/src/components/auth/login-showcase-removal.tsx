import { CursorIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { CdnImage, type CdnImageProps } from "../common/cdn-image";

/**
 * Object removal is a local edit, so a before/after wipe hides it. Instead a cursor pins the
 * object, as on the canvas, and the original fades into the result once.
 */
export function ShowcaseRemoval({
  still,
  before,
  point,
  loadBefore,
  ready,
  current,
  playing,
  reduced,
}: {
  still: CdnImageProps;
  before: string;
  point: { x: number; y: number };
  loadBefore: boolean;
  ready: boolean;
  current: boolean;
  playing: boolean;
  reduced: boolean;
}) {
  const [beforeLoaded, setBeforeLoaded] = useState(false);
  const animate = current && ready && beforeLoaded && !reduced;
  const position = { left: `${point.x * 100}%`, top: `${point.y * 100}%` };

  return (
    <div className="showcase-removal" data-animate={animate} data-running={playing}>
      <div className="showcase-photo">
        <div className="showcase-photo-plane">
          <CdnImage {...still} className="showcase-photo-image" />
          {loadBefore && (
            <CdnImage
              src={before}
              alt=""
              aria-hidden="true"
              className="showcase-photo-image showcase-removal-before"
              fetchPriority="low"
              onLoad={() => setBeforeLoaded(true)}
            />
          )}
          {animate && (
            <div className="showcase-removal-cue" style={position} aria-hidden="true">
              <span className="showcase-removal-ripple" />
              <span className="showcase-removal-pin" />
              <CursorIcon className="showcase-removal-cursor" size={26} weight="fill" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
