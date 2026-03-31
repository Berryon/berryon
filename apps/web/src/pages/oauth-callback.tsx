import { useEffect } from "react";

/**
 * OAuth popup callback handler.
 * This page runs inside the OAuth popup window after successful authentication.
 * It signals the opener window via postMessage and closes automatically.
 */
export function OAuthCallbackPage() {
  useEffect(() => {
    if (window.opener) {
      window.opener.postMessage(
        { type: "oauth-callback", success: true },
        window.location.origin,
      );
    }
    setTimeout(() => window.close(), 100);
  }, []);

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        height: "100vh",
        background: "#0C0C0E",
        color: "hsl(220, 18%, 92%)",
        fontFamily: "Inter, sans-serif",
      }}
    >
      <p>登录成功，正在返回...</p>
    </div>
  );
}
