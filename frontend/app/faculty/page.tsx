"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loading } from "@/components/ui";

export default function FacultyRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/organizations");
  }, [router]);

  return <Loading label="Redirecting to organization portal..." />;
}
