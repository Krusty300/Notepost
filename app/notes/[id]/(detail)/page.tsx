import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { NoteDetail } from "@/components/note-detail";
import { loadNoteDetail } from "@/lib/note-detail-data";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Note",
  robots: {
    index: false,
    follow: false,
  },
};

type NotePageProps = {
  params: Promise<{ id: string }>;
};

export default async function NotePage({ params }: NotePageProps) {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  const { id } = await params;
  const detail = await loadNoteDetail(id, user.id);

  if (!detail) {
    notFound();
  }

  return <NoteDetail key={detail.note.id} userId={user.id} {...detail} />;
}
