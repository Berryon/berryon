import { ImageIcon, VideoCameraIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";

interface MediaPlaceholderProps {
  mediaType: "image" | "video";
  status: "draft" | "generating";
  width: number;
  height: number;
}

export function MediaPlaceholder({ mediaType, status, width, height }: MediaPlaceholderProps) {
  const isVideo = mediaType === "video";
  const Icon = isVideo ? VideoCameraIcon : ImageIcon;
  const { t } = useTranslation("canvas");

  return (
    <div
      style={{
        width,
        height,
        borderRadius: "0.75rem",
        overflow: "hidden",
        position: "relative",
        background: "linear-gradient(180deg, rgba(34,34,40,0.96) 0%, rgba(22,22,27,0.98) 100%)",
        border: "1px solid rgba(255,255,255,0.08)",
        boxShadow: "0 18px 42px rgba(0,0,0,0.22)",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)",
          backgroundSize: "24px 24px",
          opacity: 0.32,
        }}
      />
      {status === "generating" ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            overflow: "hidden",
          }}
        >
          <div
            className="berryon-placeholder-shine"
            style={{
              position: "absolute",
              inset: "-20%",
              background:
                "linear-gradient(110deg, transparent 32%, rgba(255,255,255,0.04) 42%, rgba(255,255,255,0.18) 50%, rgba(255,255,255,0.05) 58%, transparent 68%)",
            }}
          />
        </div>
      ) : null}
      <div
        style={{
          position: "absolute",
          inset: 0,
          padding: "14px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div
            style={{
              fontSize: "11px",
              lineHeight: 1.2,
              color: "rgba(255,255,255,0.36)",
              letterSpacing: "0.08em",
            }}
          >
            {isVideo ? t("mediaMode.video") : t("mediaMode.image")}
          </div>
          <div
            style={{
              width: "7px",
              height: "7px",
              borderRadius: "999px",
              background:
                status === "generating" ? "rgba(255,255,255,0.92)" : "rgba(255,255,255,0.22)",
              boxShadow: status === "generating" ? "0 0 14px rgba(255,255,255,0.28)" : "none",
            }}
          />
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flex: 1,
          }}
        >
          {status === "draft" ? (
            <div
              style={{
                width: "52px",
                height: "52px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "rgba(255,255,255,0.9)",
              }}
            >
              <Icon size={28} weight="regular" />
            </div>
          ) : null}
        </div>
        <div
          style={{
            fontSize: "10px",
            lineHeight: 1.2,
            color: "rgba(255,255,255,0.28)",
          }}
        >
          {Math.round(width)} × {Math.round(height)}
        </div>
      </div>
    </div>
  );
}
