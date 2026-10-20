// @effect-diagnostics-next-line asyncFunction:off -- Native browser HTTP boundary uses promises without shipping an Effect runtime.
export const request = async (
  path: string,
  options: RequestInit,
  signal: AbortSignal
) => {
  // @effect-diagnostics-next-line globalFetch:off -- Call the existing authenticated capability projections from the browser.
  const response = await fetch(`/browser${path}`, {
    ...options,
    cache: "no-store",
    headers: {
      "Content-Type":
        options.body instanceof Blob ? options.body.type : "application/json",
    },
    signal,
  });

  if (response.status === 401) {
    throw new Error(
      "Browser access is unavailable. Connect through Tailscale and check MURMUR_WEB_TOKEN on the server."
    );
  }

  if (!response.ok) {
    throw new Error(
      `Could not load your notes (HTTP ${response.status}). Try again.`
    );
  }

  return response;
};
