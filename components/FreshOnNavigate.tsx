"use client";

import { useRouter } from "next/navigation";
import { Fragment, type ReactNode } from "react";

/**
 * Next.js keeps visited pages alive in the background, so a trip page could show
 * an old copy of the trip after changes made in Today mode. This starts the page
 * fresh on each new visit (link or button), while browser Back still restores it.
 */
export default function FreshOnNavigate({ children }: { children: ReactNode }) {
  const { bfcacheId } = useRouter();
  return <Fragment key={bfcacheId}>{children}</Fragment>;
}
