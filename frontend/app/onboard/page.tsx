"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loading } from "@/components/ui";

export default function OnboardRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/scanner");
  }, [router]);

  return <Loading label="Redirecting to resume scanner..." />;
}
