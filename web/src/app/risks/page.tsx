"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, GraduationCap } from "lucide-react";
import { RiskListPanel } from "@/components/grading/RiskListPanel";
import { useAuth } from "@/lib/auth/context";

export default function RisksPage() {
  const router = useRouter();
  const { user, isInitializing, bootstrapError } = useAuth();
  const userId = user?.id;
  const userRole = user?.role;

  useEffect(() => {
    if (!isInitializing && !userId && !bootstrapError) {
      router.replace("/login");
    }
  }, [isInitializing, userId, bootstrapError, router]);

  const canViewRisks = userRole === "teacher";

  return (
    <div className="min-h-screen bg-page">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-16 max-w-[1040px] items-center justify-between px-4 sm:px-6">
          <Link href="/dashboard" className="inline-flex min-h-[44px] items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-[6px] bg-selected text-accent">
              <GraduationCap className="h-[18px] w-[18px]" strokeWidth={1.5} aria-hidden="true" />
            </span>
            <span className="text-[16px] font-semibold text-ink">Examory</span>
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-[13px] font-medium text-secondary underline underline-offset-4 hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            <span>Dashboard</span>
          </Link>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-[1040px] px-4 py-8 sm:px-6"
      >
        {isInitializing ? (
          <div
            role="status"
            aria-busy="true"
            className="rounded-[8px] border border-border bg-surface p-6 text-[15px] text-secondary"
          >
            Loading session...
          </div>
        ) : !userId ? null : !canViewRisks ? (
          <div className="mx-auto max-w-[640px] space-y-4 rounded-[8px] border border-border bg-surface p-6">
            <h1 className="text-[22px] font-semibold text-ink">Access restricted</h1>
            <p className="text-[15px] leading-[1.5] text-secondary">
              Risk signals and evidence are available only to teachers. Students and
              administrators do not have default access to risk signals or evidence.
            </p>
            <Link
              href="/dashboard"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] border border-border-control bg-surface px-4 text-[13px] font-medium text-ink hover:bg-selected"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              <span>Back to dashboard</span>
            </Link>
          </div>
        ) : (
          <RiskListPanel />
        )}
      </main>
    </div>
  );
}
