"use client";

import { useEffect, useState, useSyncExternalStore, type RefObject } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

export function useReducedMotion() {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(QUERY);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}

let webgl: boolean | undefined;

function detectWebGL() {
  if (webgl === undefined) {
    const context = document.createElement("canvas").getContext("webgl2");
    webgl = !!context;
    context?.getExtension("WEBGL_lose_context")?.loseContext();
  }
  return webgl;
}

export function useWebGL() {
  return useSyncExternalStore(
    () => () => {},
    detectWebGL,
    () => false,
  );
}

// `near` latches once the element is close, so the 3D code is only fetched when needed;
// `visible` follows it, so nothing renders while it is off screen.
export function useNearViewport(ref: RefObject<Element | null>, margin = "200px") {
  const [state, setState] = useState({ near: false, visible: false });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) =>
        setState((s) => ({ near: s.near || entry.isIntersecting, visible: entry.isIntersecting })),
      { rootMargin: margin },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, margin]);
  return state;
}
