import { notFound } from "next/navigation";
import type { ReactNode } from "react";

export default function RegisterLayout({ children }: { children: ReactNode }) {
  if (process.env.NEXT_PUBLIC_REGISTRATION_ENABLED === "false") notFound();
  return children;
}
