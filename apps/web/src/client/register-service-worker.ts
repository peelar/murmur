// @effect-diagnostics-next-line asyncFunction:off -- Service worker registration is a native browser promise; a failed registration surfaces as the browser's unhandled rejection and the app keeps working online.
export const registerServiceWorker = async () => {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) {
    return;
  }

  await navigator.serviceWorker.register("/sw.js", { scope: "/" });
};
