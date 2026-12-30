import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Quiz attempt · Examory",
};

export default function AttemptLayout({ children }: { children: ReactNode }) {
  return children;
}
