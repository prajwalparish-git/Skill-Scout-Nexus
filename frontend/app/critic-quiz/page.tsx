"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loading } from "@/components/ui";

export default function CriticQuizRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/quiz");
  }, [router]);

  return <Loading label="Redirecting to critic-checked quiz..." />;
}
