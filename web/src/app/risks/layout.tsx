import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Risk review · Examory",
};

export default function RisksLayout({ children }: { children: ReactNode }) {
  return children;
}
