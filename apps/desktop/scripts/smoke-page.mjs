export async function signedInPage() {
  if (
    !/^\/app(?:\/|$)/.test(location.pathname) ||
    !document.body?.innerText.trim() ||
    !document.querySelector("button, [role=button], a[href]")
  )
    return false;
  const response = await fetch("/api/auth/get-session");
  return response.ok && Boolean((await response.json())?.user?.id);
}

export async function signInPage() {
  if (!document.querySelector("dialog[open] button")) return false;
  const response = await fetch("/api/desktop/ai-status");
  return response.ok && (await response.json()).cloudReady === false;
}

export async function accountPage(required) {
  const state = await window.berryonDesktop.account.getState();
  return (
    state.required === required &&
    state.status === "signed_out" &&
    state.user === null &&
    state.balanceMicroUsd === null
  );
}

export async function checkPage(url, requireAccount) {
  const page = requireAccount ? signInPage : signedInPage;
  const socket = new WebSocket(url);
  try {
    return await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => resolve(false), 2000);
      socket.onclose = () => {
        clearTimeout(timeout);
        resolve(false);
      };
      socket.onerror = () => reject(new Error("DevTools connection failed"));
      socket.onopen = () =>
        socket.send(
          JSON.stringify({
            id: 1,
            method: "Runtime.evaluate",
            params: {
              expression: `(${page.toString()})().then((ready) => ready && (${accountPage.toString()})(${requireAccount}))`,
              awaitPromise: true,
              returnByValue: true,
            },
          }),
        );
      socket.onmessage = ({ data }) => {
        const response = JSON.parse(data);
        if (response.id === 1) resolve(response.result?.result?.value === true);
      };
    });
  } finally {
    socket.close();
  }
}
