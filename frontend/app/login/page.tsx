"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useCandidate } from "@/lib/candidate";
import { AuthDialog } from "@/components/site/auth";
import { Brand } from "@/components/site/Brand";
import { Loading } from "@/components/ui";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next") || "/dashboard";
  const { candidate, loading } = useCandidate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");

  useEffect(() => {
    if (!loading && candidate) {
      router.replace(next);
    }
  }, [candidate, loading, next, router]);

  if (loading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <Loading label="Checking session..." />
      </div>
    );
  }

  return (
    <div className="relative min-h-screen flex flex-col justify-between p-4 sm:p-8">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between">
        <Link href="/" className="inline-flex items-center gap-2 rounded-lg text-ink">
          <Brand height={14} />
        </Link>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-ink"
        >
          <ArrowLeft size={16} aria-hidden /> Back to home
        </Link>
      </div>

      <div className="my-auto flex flex-col items-center justify-center py-12">
        <AuthDialog
          mode={mode}
          next={next}
          setMode={(m) => setMode(m === "recover" ? "signin" : m)}
          onClose={() => router.push(next || "/")}
        />
      </div>

      <div className="mx-auto flex w-full max-w-6xl items-center justify-between text-xs text-muted border-t border-hair pt-4">
        <span>© {new Date().getFullYear()} Skill Scout Nexus</span>
        <div className="flex gap-4">
          <Link href="/docs" className="hover:text-ink">
            Documentation
          </Link>
          <Link href="/privacy" className="hover:text-ink">
            Privacy
          </Link>
          <Link href="/terms" className="hover:text-ink">
            Terms
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <Loading label="Loading sign-in..." />
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
