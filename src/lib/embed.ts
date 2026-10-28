"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/** True when the page runs inside the patient profile modal iframe (or ?embed=1). */
export function useEmbedMode() {
  const searchParams = useSearchParams();
  const fromQuery = searchParams.get("embed") === "1";
  const [inFrame, setInFrame] = useState(false);

  useEffect(() => {
    setInFrame(window.self !== window.top);
  }, []);

  return fromQuery || inFrame;
}

export function withEmbed(href: string, embed: boolean) {
  if (!embed) return href;
  const join = href.includes("?") ? "&" : "?";
  return `${href}${join}embed=1`;
}
