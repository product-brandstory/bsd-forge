/**
 * Runs before React hydrates. Filters Chrome-extension noise that Next.js
 * otherwise surfaces as app error overlays.
 */

function isExtensionNoise(value: unknown): boolean {
  let text = "";
  try {
    if (value instanceof Error) {
      text = `${value.message}\n${value.stack ?? ""}`;
    } else if (typeof value === "string") {
      text = value;
    } else {
      text = JSON.stringify(value);
    }
  } catch {
    text = String(value ?? "");
  }

  return (
    text.includes("chrome-extension://") ||
    text.includes("moz-extension://") ||
    text.includes("bis_skin_checked") ||
    text.includes("cz-shortcut-listen") ||
    text.includes("__processed_") ||
    text.includes("bis_register") ||
    /reading 'M_ID'/.test(text)
  );
}

function shouldIgnoreConsoleArgs(args: unknown[]): boolean {
  return args.some((arg) => isExtensionNoise(arg));
}

if (typeof window !== "undefined") {
  const originalError = console.error.bind(console);
  const originalWarn = console.warn.bind(console);

  console.error = (...args: unknown[]) => {
    if (shouldIgnoreConsoleArgs(args)) return;
    originalError(...args);
  };

  console.warn = (...args: unknown[]) => {
    if (shouldIgnoreConsoleArgs(args)) return;
    originalWarn(...args);
  };

  window.addEventListener(
    "error",
    (event) => {
      if (
        isExtensionNoise(event.error) ||
        isExtensionNoise(event.message) ||
        isExtensionNoise(event.filename)
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true,
  );

  window.addEventListener(
    "unhandledrejection",
    (event) => {
      if (isExtensionNoise(event.reason)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true,
  );
}
