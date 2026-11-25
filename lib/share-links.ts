import { createHash, randomBytes } from "node:crypto";

import { extractImageIds } from "@/lib/images-shared";
import type { ShareExpiry } from "@/lib/notes-shared";
import { prisma } from "@/lib/prisma";

const SHARE_TOKEN_BYTES = 24;
const MAX_TOKEN_LENGTH = 256;

const SHARE_EXPIRY_DAYS: Record<ShareExpiry, number | null> = {
  never: null,
  "1d": 1,
  "7d": 7,
  "30d": 30,
};

export function createShareToken() {
  return randomBytes(SHARE_TOKEN_BYTES).toString("base64url");
}

export function hashShareToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function shareExpiryDate(expiresIn: ShareExpiry) {
  const days = SHARE_EXPIRY_DAYS[expiresIn];
  if (days === null) return null;

  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

export function isValidShareToken(token: string | null | undefined) {
  return typeof token === "string" && token.length > 0 && token.length <= MAX_TOKEN_LENGTH;
}

export async function getShareByToken(token: string) {
  if (!isValidShareToken(token)) return null;

  const tokenHash = hashShareToken(token);

  return prisma.noteShare.findFirst({
    where: {
      tokenHash,
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
    select: { noteId: true, userId: true },
  });
}

export async function getNoteForShareToken(noteId: string, token: string) {
  const share = await getShareByToken(token);
  if (!share || share.noteId !== noteId) return null;

  return prisma.note.findFirst({
    where: { id: share.noteId, userId: share.userId, deletedAt: null },
  });
}

export async function canAccessSharedImage(imageId: string, token: string) {
  const share = await getShareByToken(token);
  if (!share) return false;

  const note = await prisma.note.findFirst({
    where: { id: share.noteId, userId: share.userId, deletedAt: null },
    select: { content: true },
  });

  if (!note || !extractImageIds(note.content).includes(imageId)) return false;

  const image = await prisma.noteImage.findFirst({
    where: { id: imageId, userId: share.userId },
    select: { id: true },
  });

  return Boolean(image);
}
