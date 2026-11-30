import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Manage notebooks",
  description: "Create, rename, and delete the notebooks used by your notes.",
  robots: {
    index: false,
    follow: false,
  },
};

/** Legacy bookmark: notebook upkeep now lives in the shared workspace drawer. */
export default async function NotebooksPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  redirect("/notes?organize=notebooks");
}
