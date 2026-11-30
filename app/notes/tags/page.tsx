import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Manage tags",
  description: "Create, rename, merge, and delete the tags used by your notes.",
  robots: {
    index: false,
    follow: false,
  },
};

/** Legacy bookmark: tag upkeep now lives in the shared workspace drawer. */
export default async function TagsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  redirect("/notes?organize=tags");
}
