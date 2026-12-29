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

export async function checkPage(url) {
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
              expression: `(${signedInPage.toString()})()`,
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
