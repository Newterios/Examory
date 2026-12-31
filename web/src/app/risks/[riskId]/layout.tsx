import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Risk signal · Examory",
};

export default function RiskDetailLayout({ children }: { children: ReactNode }) {
  return children;
}
