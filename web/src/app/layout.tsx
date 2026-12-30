import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { SkipLink } from "@/components/ui/SkipLink";
import { AuthProvider } from "@/lib/auth/context";
import "./globals.css";

const geist = Geist({
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  weight: ["400", "500", "600"],
  variable: "--font-geist",
});

export const metadata: Metadata = {
  title: "Examory",
  description:
    "Examory AI-Powered LMS Platform for academic integrity, personalized learning analytics, and anomaly detection.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geist.variable} h-full antialiased`}>
      <body className="min-h-full bg-page text-ink font-sans">
        <SkipLink />
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
