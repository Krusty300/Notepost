import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { NoteEditorPage } from "@/components/note-editor-page";
import { loadNoteDetail } from "@/lib/note-detail-data";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Edit note",
  robots: {
    index: false,
    follow: false,
  },
};

type EditNotePageProps = {
  params: Promise<{ id: string }>;
};

export default async function EditNotePage({ params }: EditNotePageProps) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { id } = await params;
  const detail = await loadNoteDetail(id, user.id);
  if (!detail) notFound();

  return <NoteEditorPage noteId={id} />;
}
