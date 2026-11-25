import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { TrashApp } from "@/components/trash-app";
import { getTrashedNotes } from "@/lib/notes-query";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Trash",
  description: "Restore or permanently delete recently deleted notes.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function TrashPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  const notes = await getTrashedNotes(user.id);

  return <TrashApp userId={user.id} notes={notes} />;
}
