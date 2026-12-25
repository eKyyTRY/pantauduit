import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { REGISTRATION_ENABLED } from "@/lib/auth-flags";

export default function RegisterLayout({ children }: { children: ReactNode }) {
  if (!REGISTRATION_ENABLED) notFound();
  return children;
}
