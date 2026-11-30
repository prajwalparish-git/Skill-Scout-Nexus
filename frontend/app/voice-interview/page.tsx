"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loading } from "@/components/ui";

export default function VoiceInterviewRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/interview");
  }, [router]);

  return <Loading label="Redirecting to mock interview..." />;
}
