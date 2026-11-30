import type { Metadata } from "next";
import { DocsShell } from "@/components/docs/DocsShell";

export const metadata: Metadata = {
  title: {
    default: "Documentation · Skill Scout Nexus",
    template: "%s · Documentation · Skill Scout Nexus",
  },
  description:
    "Comprehensive guides for developers, organizations, and individual students running Skill Scout Nexus.",
};

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return <DocsShell>{children}</DocsShell>;
}
