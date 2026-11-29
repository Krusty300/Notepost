import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { NotesApp } from "@/components/notes-app";
import { NOTE_PAGE_SIZE } from "@/lib/notes-shared";
import { getNotesPage } from "@/lib/notes-query";
import { getCurrentUser } from "@/lib/session";
import { getTags } from "@/lib/tag-directory";

export const metadata: Metadata = {
  title: "Your notes",
  description: "Your private notes workspace.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function NotesPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  const initialPage = await getNotesPage({
    userId: user.id,
    limit: NOTE_PAGE_SIZE,
  });

  return (
    <NotesApp
      user={{
        id: user.id,
        name: user.name,
        email: user.email,
      }}
      initialNotes={initialPage.notes}
      initialTags={initialPage.tags}
      initialNotebooks={initialPage.notebooks}
      initialTagDirectory={await getTags(user.id)}
      initialNextCursor={initialPage.nextCursor}
    />
  );
}
