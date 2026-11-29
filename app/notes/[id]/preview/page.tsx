import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeftIcon } from "lucide-react";
import { notFound, redirect } from "next/navigation";

import { NotePreviewPanel } from "@/components/note-preview";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { withImageToken } from "@/lib/images-shared";
import { serializeNote } from "@/lib/notes-query";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";
import { getNoteForShareToken } from "@/lib/share-links";

// Share links can be revoked at any time, so the token check must run per request.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Note preview",
  robots: {
    index: false,
    follow: false,
  },
};

type NotePreviewPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ token?: string | string[] }>;
};

export default async function NotePreviewPage({
  params,
  searchParams,
}: NotePreviewPageProps) {
  const { id } = await params;
  const { token } = await searchParams;
  const shareToken = typeof token === "string" ? token : null;

  let note = shareToken ? await getNoteForShareToken(id, shareToken) : null;
  const shared = Boolean(note);

  if (!note) {
    const user = await getCurrentUser();

    if (!user) {
      if (shareToken) notFound();
      redirect("/login");
    }

    note = await prisma.note.findFirst({
      where: { id, userId: user.id, deletedAt: null },
    });

    if (!note) notFound();
  }

  const previewNote = serializeNote({
    ...note,
    content: withImageToken(note.content, shared ? shareToken : null),
  });

  return (
    <main id="main-content" className="notes-paper min-h-dvh">
      <div className="mx-auto w-full max-w-xl px-6 pt-8 pb-24 focus:outline-none" tabIndex={-1}>
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
          {!shared && (
            <Button asChild variant="ghost" size="sm" className="-ml-3">
              <Link href="/notes">
                <ArrowLeftIcon aria-hidden />
                Back to notes
              </Link>
            </Button>
          )}
          <Badge variant="secondary" className="rounded-full">
            {shared ? "Shared note" : "Private preview"}
          </Badge>
        </header>

        <NotePreviewPanel
          note={previewNote}
          imageToken={shared ? shareToken : null}
          showFullLink={!shared}
          showCopyLink={!shared}
          className="surface-shadow w-full"
        />

        <p className="mt-5 text-center text-xs text-muted-foreground">
          {shared
            ? "Anyone with this link can view this note while the link is active."
            : "This preview link is private. Only you can open it while signed in."}
        </p>
      </div>
    </main>
  );
}
