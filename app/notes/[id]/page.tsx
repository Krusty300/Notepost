import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { NoteDetail } from "@/components/note-detail";
import { serializeNote } from "@/lib/notes-query";
import { prisma } from "@/lib/prisma";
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
  const note = await prisma.note.findFirst({
    where: { id, userId: user.id, deletedAt: null },
    include: { notebook: { select: { name: true } } },
  });

  if (!note) {
    notFound();
  }

  const share = await prisma.noteShare.findUnique({
    where: { noteId: id },
    select: { expiresAt: true },
  });
  const shareActive = Boolean(
    share && (!share.expiresAt || share.expiresAt > new Date()),
  );

  const { notebook, ...noteRow } = note;

  return (
    <NoteDetail
      userId={user.id}
      note={serializeNote(noteRow)}
      notebookName={notebook?.name ?? null}
      shareActive={shareActive}
      shareExpiresAt={shareActive ? (share?.expiresAt?.toISOString() ?? null) : null}
    />
  );
}
