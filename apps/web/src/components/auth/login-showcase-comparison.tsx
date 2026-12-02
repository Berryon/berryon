import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage, type CdnImageProps } from "../common/cdn-image";

const beforeShareProperty = "--showcase-before-share";

export function ShowcaseComparison({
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
  point?: { x: number; y: number };
  loadBefore: boolean;
  ready: boolean;
  current: boolean;
  playing: boolean;
  reduced: boolean;
}) {
  const { t } = useTranslation("auth");
  const view = useRef<HTMLDivElement>(null);
  const [beforeLoaded, setBeforeLoaded] = useState(false);
  const [manualShare, setManualShare] = useState<number>();
  const canCompare = ready && beforeLoaded;
  const animate =
    current &&
    canCompare &&
    !reduced &&
    manualShare === undefined &&
    typeof CSS !== "undefined" &&
    typeof CSS.registerProperty === "function";
  const split = manualShare ?? 0;

  useEffect(() => {
    if (!current) setManualShare(undefined);
  }, [current]);

  function takeOver() {
    if (!animate || !view.current) return;
    const animatedSplit = parseFloat(
      getComputedStyle(view.current).getPropertyValue(beforeShareProperty),
    );
    if (Number.isFinite(animatedSplit)) setManualShare(Math.round(animatedSplit));
  }

  return (
    <div
      className="showcase-comparison"
      data-animate={animate}
      data-running={playing}
      ref={view}
      style={{ [beforeShareProperty]: `${split}%` } as CSSProperties}
    >
      <div className="showcase-photo">
        <div className="showcase-photo-plane">
          <CdnImage {...still} className="showcase-photo-image" />
        </div>
      </div>
      {loadBefore && (
        <div className="showcase-photo showcase-before" aria-hidden="true">
          <div className="showcase-photo-plane">
            <CdnImage
              src={before}
              alt=""
              className="showcase-photo-image"
              fetchPriority="low"
              onLoad={() => setBeforeLoaded(true)}
            />
            {point && (
              <span
                className="showcase-point"
                style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }}
              />
            )}
          </div>
        </div>
      )}
      {canCompare && current && (
        <>
          <input
            className="showcase-range"
            type="range"
            aria-label={t("story.compare")}
            aria-valuetext={t("story.share", { after: 100 - split, before: split })}
            min={0}
            max={100}
            step={1}
            value={split}
            onFocus={takeOver}
            onChange={(event) => setManualShare(event.currentTarget.valueAsNumber)}
          />
          <div className="showcase-divider" aria-hidden="true" />
          <div className="showcase-handle" aria-hidden="true">
            <CaretLeftIcon size={11} weight="bold" />
            <CaretRightIcon size={11} weight="bold" />
          </div>
        </>
      )}
    </div>
  );
}
