"use client";

import { useEffect } from "react";

const EXT_ATTR_PREFIXES = ["bis_", "__processed_", "cz-shortcut"];

function isExtensionNoise(value: unknown): boolean {
  const text = String(
    value instanceof Error
      ? `${value.message}\n${value.stack ?? ""}`
      : value ?? "",
  );
  return (
    text.includes("chrome-extension://") ||
    text.includes("moz-extension://") ||
    text.includes("M_ID") ||
    text.includes("bis_skin_checked")
  );
}

function stripExtensionAttrs(node: Element) {
  const remove: string[] = [];
  for (const attr of Array.from(node.attributes)) {
    if (
      EXT_ATTR_PREFIXES.some((prefix) => attr.name.startsWith(prefix)) ||
      attr.name === "cz-shortcut-listen"
    ) {
      remove.push(attr.name);
    }
  }
  for (const name of remove) node.removeAttribute(name);
}

/**
 * Browser extensions mutate the DOM and throw into the page.
 * Next.js then shows those as app errors. This guard keeps Forge clean.
 */
export function ExtensionGuard() {
  useEffect(() => {
    const stripTree = (root: ParentNode) => {
      if (root instanceof Element) stripExtensionAttrs(root);
      root.querySelectorAll?.("*").forEach((el) => stripExtensionAttrs(el));
    };

    stripTree(document.documentElement);

    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === "attributes" && mutation.target instanceof Element) {
          stripExtensionAttrs(mutation.target);
        }
        mutation.addedNodes.forEach((node) => {
          if (node instanceof Element) stripTree(node);
        });
      }
    });

    observer.observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
    });

    const onError = (event: ErrorEvent) => {
      if (
        isExtensionNoise(event.error) ||
        isExtensionNoise(event.message) ||
        isExtensionNoise(event.filename)
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };

    const onRejection = (event: PromiseRejectionEvent) => {
      if (isExtensionNoise(event.reason)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };

    window.addEventListener("error", onError, true);
    window.addEventListener("unhandledrejection", onRejection, true);

    return () => {
      observer.disconnect();
      window.removeEventListener("error", onError, true);
      window.removeEventListener("unhandledrejection", onRejection, true);
    };
  }, []);

  return null;
}
