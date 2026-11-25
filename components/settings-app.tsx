"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircleIcon,
  ArrowLeftIcon,
  FileJsonIcon,
  FileTextIcon,
  ImagesIcon,
  LoaderCircleIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

import { AppearanceSettings } from "@/components/appearance-settings";
import { PasswordInput } from "@/components/auth/password-input";
import { PasswordStrength } from "@/components/auth/password-strength";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  changePassword,
  deleteUser,
  updateUser,
  useSession,
} from "@/lib/auth-client";
import {
  backupImageFileName,
  base64ToBytes,
  formatBytes,
  replaceImageUrls,
  type BackupImage as NotesBackupImage,
  type NoteImageMeta,
} from "@/lib/images-shared";
import {
  markdownFileName,
  MAX_IMPORT_IMAGES,
  MAX_IMPORT_NOTES,
  noteToMarkdown,
  parseMarkdownNote,
  parseNotesBackup,
  type ImportedNote,
  type NotesBackup,
} from "@/lib/notes-files";
import { cn } from "@/lib/utils";

type Status = { type: "success" | "error"; text: string };

type SettingsAppProps = {
  user: {
    name?: string | null;
    email?: string | null;
  };
};

function StatusMessage({ status }: { status: Status | null }) {
  if (!status) return null;

  return (
    <p
      role={status.type === "error" ? "alert" : "status"}
      aria-live={status.type === "error" ? "assertive" : "polite"}
      className={cn(
        "rounded-md px-3 py-2 text-xs",
        status.type === "error"
          ? "bg-destructive/10 text-destructive"
          : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
      )}
    >
      {status.text}
    </p>
  );
}

function fileStamp() {
  return new Date().toISOString().slice(0, 10);
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function validNewPassword(value: string) {
  return (
    value.length >= 8 &&
    value.length <= 72 &&
    /[a-z]/.test(value) &&
    /[A-Z]/.test(value) &&
    /\d/.test(value) &&
    /[^A-Za-z0-9]/.test(value)
  );
}

export function SettingsApp({ user }: SettingsAppProps) {
  const router = useRouter();
  const { refetch } = useSession();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(user.name ?? "");
  const [profileStatus, setProfileStatus] = useState<Status | null>(null);
  const [profileBusy, setProfileBusy] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordStatus, setPasswordStatus] = useState<Status | null>(null);
  const [passwordBusy, setPasswordBusy] = useState(false);

  const [importMode, setImportMode] = useState<"merge" | "replace">("merge");
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [dataStatus, setDataStatus] = useState<Status | null>(null);
  const [dataWarnings, setDataWarnings] = useState<string[]>([]);
  const [dataBusy, setDataBusy] = useState<string | null>(null);

  const [images, setImages] = useState<NoteImageMeta[]>([]);
  const [imagesLoaded, setImagesLoaded] = useState(false);
  const [imageBusyId, setImageBusyId] = useState<string | null>(null);
  const [imageStatus, setImageStatus] = useState<Status | null>(null);

  const [deletePassword, setDeletePassword] = useState("");
  const [deleteStatus, setDeleteStatus] = useState<Status | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  useEffect(() => {
    let active = true;

    fetch("/api/images")
      .then((response) => {
        if (!response.ok) throw new Error("Could not load your images.");
        return response.json() as Promise<{ images: NoteImageMeta[] }>;
      })
      .then((data) => {
        if (active) setImages(data.images);
      })
      .catch((error: unknown) => {
        if (!active) return;

        setImageStatus({
          type: "error",
          text:
            error instanceof Error ? error.message : "Could not load your images.",
        });
      })
      .finally(() => {
        if (active) setImagesLoaded(true);
      });

    return () => {
      active = false;
    };
  }, []);

  async function removeImage(id: string) {
    if (imageBusyId) return;

    setImageBusyId(id);
    setImageStatus(null);

    try {
      const response = await fetch(`/api/images/${id}`, { method: "DELETE" });

      if (!response.ok) throw new Error("Could not delete that image.");

      setImages((current) => current.filter((image) => image.id !== id));
      setImageStatus({ type: "success", text: "Image deleted from all notes." });
    } catch (error) {
      setImageStatus({
        type: "error",
        text: error instanceof Error ? error.message : "Could not delete that image.",
      });
    } finally {
      setImageBusyId(null);
    }
  }

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();

    if (trimmed.length < 2 || trimmed.length > 40) {
      setProfileStatus({
        type: "error",
        text: "Name must be between 2 and 40 characters.",
      });
      return;
    }

    setProfileBusy(true);
    setProfileStatus(null);

    try {
      const result = await updateUser({ name: trimmed });

      if (result.error || !result.data?.status) {
        setProfileStatus({
          type: "error",
          text: result.error?.message ?? "Could not update your profile.",
        });
        return;
      }

      await refetch();
      setProfileStatus({ type: "success", text: "Profile updated." });
    } catch {
      setProfileStatus({
        type: "error",
        text: "Something went wrong. Please try again.",
      });
    } finally {
      setProfileBusy(false);
    }
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordStatus(null);

    if (!currentPassword) {
      setPasswordStatus({
        type: "error",
        text: "Enter your current password.",
      });
      return;
    }

    if (!validNewPassword(newPassword)) {
      setPasswordStatus({
        type: "error",
        text: "Choose a password with 8+ characters, upper and lowercase letters, a number, and a symbol.",
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordStatus({ type: "error", text: "The passwords don't match." });
      return;
    }

    setPasswordBusy(true);

    try {
      const result = await changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: true,
      });

      if (result.error) {
        setPasswordStatus({
          type: "error",
          text: result.error.message ?? "Could not change your password.",
        });
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordStatus({
        type: "success",
        text: "Password updated. Other signed-in devices were signed out.",
      });
    } catch {
      setPasswordStatus({
        type: "error",
        text: "Something went wrong. Please try again.",
      });
    } finally {
      setPasswordBusy(false);
    }
  }

  async function fetchBackup(): Promise<NotesBackup> {
    const response = await fetch("/api/notes/export");

    if (!response.ok) throw new Error("Could not export your notes.");

    return parseNotesBackup(await response.text());
  }

  async function handleJsonExport() {
    setDataBusy("json");
    setDataStatus(null);

    try {
      const response = await fetch("/api/notes/export");

      if (!response.ok) throw new Error("Could not export your notes.");

      downloadBlob(
        await response.blob(),
        `notes-backup-${fileStamp()}.json`,
      );
      setDataStatus({ type: "success", text: "JSON backup downloaded." });
    } catch (error) {
      setDataStatus({
        type: "error",
        text: error instanceof Error ? error.message : "Export failed.",
      });
    } finally {
      setDataBusy(null);
    }
  }

  async function handleZipExport() {
    setDataBusy("zip");
    setDataStatus(null);

    try {
      const backup = await fetchBackup();
      const files: Record<string, Uint8Array> = {};
      const used = new Set<string>();

      const imagePaths: Record<string, string> = {};

      for (const image of backup.images ?? []) {
        const fileName = backupImageFileName(image);
        imagePaths[image.id] = `../images/${fileName}`;
        files[`images/${fileName}`] = base64ToBytes(image.data);
      }

      for (const note of backup.notes) {
        files[`notes/${markdownFileName(note.title, used)}`] = strToU8(
          noteToMarkdown({
            ...note,
            content: replaceImageUrls(
              note.content,
              (id) => imagePaths[id],
            ),
          }),
        );
      }

      files["notes-backup.json"] = strToU8(
        JSON.stringify(backup, null, 2),
      );

      const zipped = zipSync(files, { level: 6 });

      downloadBlob(
        new Blob([zipped], { type: "application/zip" }),
        `notes-markdown-${fileStamp()}.zip`,
      );
      setDataStatus({
        type: "success",
        text: `Markdown archive downloaded with ${backup.notes.length} note${backup.notes.length === 1 ? "" : "s"}.`,
      });
    } catch (error) {
      setDataStatus({
        type: "error",
        text: error instanceof Error ? error.message : "Export failed.",
      });
    } finally {
      setDataBusy(null);
    }
  }

  async function handleImport() {
    if (selectedFiles.length === 0) return;

    if (
      importMode === "replace" &&
      !window.confirm(
        "Replace all current notes and images? This permanently deletes your existing notes and uploaded images before importing.",
      )
    ) {
      return;
    }

    setDataBusy("import");
    setDataStatus(null);
    setDataWarnings([]);

    const notes: ImportedNote[] = [];
    const images = new Map<string, NotesBackupImage>();
    const warnings: string[] = [];

    try {
      for (const file of selectedFiles) {
        try {
          if (/\.zip$/i.test(file.name)) {
            const entries = unzipSync(new Uint8Array(await file.arrayBuffer()));
            const backupName = Object.keys(entries).find((name) =>
              name.toLowerCase().endsWith("notes-backup.json"),
            );

            if (backupName) {
              const backup = parseNotesBackup(strFromU8(entries[backupName]));
              notes.push(...backup.notes);

              for (const image of backup.images ?? []) {
                images.set(image.id, image);
              }
            } else {
              const markdownNames = Object.keys(entries).filter((name) =>
                /\.(md|markdown)$/i.test(name),
              );

              if (markdownNames.length === 0) {
                throw new Error("no notes were found in this archive");
              }

              for (const name of markdownNames) {
                notes.push(
                  parseMarkdownNote(
                    name.split("/").pop() ?? name,
                    strFromU8(entries[name]),
                  ),
                );
              }

              warnings.push(
                `${file.name}: no notes-backup.json was found, so archived images were skipped.`,
              );
            }

            continue;
          }

          const text = await file.text();
          const looksLikeJson =
            /\.json$/i.test(file.name) ||
            text.trimStart().startsWith("{") ||
            text.trimStart().startsWith("[");

          if (looksLikeJson) {
            const backup = parseNotesBackup(text);
            notes.push(...backup.notes);

            for (const image of backup.images ?? []) {
              images.set(image.id, image);
            }
          } else {
            notes.push(parseMarkdownNote(file.name, text));
          }
        } catch (error) {
          warnings.push(
            `${file.name}: ${error instanceof Error ? error.message : "could not read file"}`,
          );
        }
      }

      if (notes.length === 0) {
        throw new Error(
          warnings.join(" ") || "No notes were found in the selected files.",
        );
      }

      if (notes.length > MAX_IMPORT_NOTES) {
        throw new Error(
          `You can import at most ${MAX_IMPORT_NOTES} notes at once.`,
        );
      }

      if (images.size > MAX_IMPORT_IMAGES) {
        throw new Error(
          `You can import at most ${MAX_IMPORT_IMAGES} images at once.`,
        );
      }

      const response = await fetch("/api/notes/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: importMode,
          notes,
          images: Array.from(images.values()),
        }),
      });
      const result = (await response.json().catch(() => ({}))) as {
        error?: string;
        imported?: number;
        importedImages?: number;
      };

      if (!response.ok) {
        throw new Error(result.error ?? "Could not import your notes.");
      }

      const importedNotes = result.imported ?? notes.length;
      const importedImages = result.importedImages ?? images.size;

      setDataStatus({
        type: "success",
        text: `Imported ${importedNotes} note${importedNotes === 1 ? "" : "s"} and ${importedImages} image${importedImages === 1 ? "" : "s"}.`,
      });
      setDataWarnings(warnings);
      setSelectedFiles([]);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (error) {
      setDataStatus({
        type: "error",
        text: error instanceof Error ? error.message : "Import failed.",
      });
      setDataWarnings(warnings);
    } finally {
      setDataBusy(null);
    }
  }

  async function handleDeleteAccount() {
    setDeleteStatus(null);

    if (
      !window.confirm(
        "Permanently delete your account and all notes? This cannot be undone.",
      )
    ) {
      return;
    }

    setDeleteBusy(true);

    try {
      const result = await deleteUser({
        password: deletePassword,
        callbackURL: `${window.location.origin}/login`,
      });

      if (result.error) {
        setDeleteStatus({
          type: "error",
          text: result.error.message ?? "Could not delete your account.",
        });
        return;
      }

      router.push("/login");
      router.refresh();
    } catch {
      setDeleteStatus({
        type: "error",
        text: "Something went wrong. Please try again.",
      });
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <main id="main-content" className="mx-auto max-w-5xl px-6 py-10">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Button asChild variant="ghost" size="sm" className="-ml-3 mb-3">
            <Link href="/notes">
              <ArrowLeftIcon aria-hidden />
              Back to notes
            </Link>
          </Button>
          <h1 className="text-3xl font-semibold tracking-tight">Settings</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage your profile, appearance, data, and account.
          </p>
        </div>
        <p className="rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground">
          {user.email ?? "Signed in"}
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="surface-shadow gap-5">
          <CardHeader>
            <CardTitle>Profile</CardTitle>
            <CardDescription>Your display name on this workspace.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleProfileSubmit} className="space-y-4" noValidate>
              <div className="space-y-1">
                <Label htmlFor="profile-name">Name</Label>
                <Input
                  id="profile-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={40}
                  autoComplete="name"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="profile-email">Email</Label>
                <Input
                  id="profile-email"
                  value={user.email ?? ""}
                  readOnly
                  aria-describedby="profile-email-help"
                  className="text-muted-foreground"
                />
                <p id="profile-email-help" className="text-[11px] text-muted-foreground">
                  Email changes are not available in this local setup.
                </p>
              </div>
              <StatusMessage status={profileStatus} />
              <Button type="submit" disabled={profileBusy}>
                {profileBusy && (
                  <LoaderCircleIcon className="size-4 animate-spin" aria-hidden />
                )}
                Save profile
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="surface-shadow gap-5">
          <CardHeader>
            <CardTitle>Appearance</CardTitle>
            <CardDescription>
              These preferences are stored in this browser.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <AppearanceSettings />
          </CardContent>
        </Card>

        <Card className="surface-shadow gap-5 lg:col-span-2">
          <CardHeader>
            <CardTitle>Password</CardTitle>
            <CardDescription>
              Changing your password signs out other devices.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handlePasswordSubmit} className="space-y-4" noValidate>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="current-password">Current password</Label>
                  <PasswordInput
                    id="current-password"
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                    autoComplete="current-password"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="new-password">New password</Label>
                  <PasswordInput
                    id="new-password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    autoComplete="new-password"
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="confirm-password">Confirm new password</Label>
                  <PasswordInput
                    id="confirm-password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    autoComplete="new-password"
                  />
                  <PasswordStrength password={newPassword} />
                </div>
              </div>
              <StatusMessage status={passwordStatus} />
              <Button type="submit" disabled={passwordBusy}>
                {passwordBusy && (
                  <LoaderCircleIcon className="size-4 animate-spin" aria-hidden />
                )}
                Change password
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="surface-shadow gap-5 lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ImagesIcon className="size-5 text-surface-accent" aria-hidden />
              Image library
            </CardTitle>
            <CardDescription>
              Images uploaded to your notes. Deleting one removes it from every
              note that uses it.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!imagesLoaded ? (
              <p className="text-sm text-muted-foreground">Loading images...</p>
            ) : images.length === 0 ? (
              <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
                No uploaded images yet. Add one from the note editor.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {images.map((image) => (
                  <div
                    key={image.id}
                    className="flex items-center gap-3 rounded-xl border bg-background/50 p-3"
                  >
                    <Image
                      src={image.url}
                      alt={image.name}
                      width={56}
                      height={56}
                      unoptimized
                      className="size-14 shrink-0 rounded-lg object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium" title={image.name}>
                        {image.name}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {formatBytes(image.size)} · {image.mimeType.split("/")[1]}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => void removeImage(image.id)}
                      disabled={imageBusyId === image.id}
                      aria-label={`Delete ${image.name}`}
                      className="size-8 shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2Icon className="size-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
            <StatusMessage status={imageStatus} />
          </CardContent>
        </Card>

        <Card className="surface-shadow gap-5 lg:col-span-2">
          <CardHeader>
            <CardTitle>Your data</CardTitle>
            <CardDescription>
              Export notes and uploaded images, or import notes from a backup
              or Markdown files.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-3 sm:grid-cols-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => void handleJsonExport()}
                disabled={dataBusy !== null}
              >
                {dataBusy === "json" ? (
                  <LoaderCircleIcon className="size-4 animate-spin" aria-hidden />
                ) : (
                  <FileJsonIcon aria-hidden />
                )}
                Download JSON backup
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => void handleZipExport()}
                disabled={dataBusy !== null}
              >
                {dataBusy === "zip" ? (
                  <LoaderCircleIcon className="size-4 animate-spin" aria-hidden />
                ) : (
                  <FileTextIcon aria-hidden />
                )}
                Download Markdown (.zip)
              </Button>
            </div>

            <Separator />

            <div className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="import-mode">Import mode</Label>
                <select
                  id="import-mode"
                  value={importMode}
                  onChange={(event) =>
                    setImportMode(event.target.value as "merge" | "replace")
                  }
                  className="h-9 rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <option value="merge">Add to existing notes</option>
                  <option value="replace">Replace all notes</option>
                </select>
                {importMode === "replace" && (
                  <p className="flex items-center gap-1.5 text-xs text-destructive">
                    <AlertCircleIcon className="size-3.5" aria-hidden />
                    Replace mode deletes your current notes and uploaded images before importing.
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <Label htmlFor="import-files">JSON/ZIP backup or Markdown files</Label>
                <Input
                  ref={fileInputRef}
                  id="import-files"
                  type="file"
                  multiple
                  accept=".json,.zip,.md,.markdown,application/json,application/zip,text/markdown,text/plain"
                  onChange={(event) =>
                    setSelectedFiles(Array.from(event.target.files ?? []))
                  }
                  aria-describedby="import-files-help"
                />
                <p id="import-files-help" className="text-[11px] text-muted-foreground">
                  JSON and ZIP backups restore uploaded images. Markdown frontmatter can set title, tags, pinned, createdAt, and updatedAt. Up to {MAX_IMPORT_NOTES} notes and {MAX_IMPORT_IMAGES} images per import.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  onClick={() => void handleImport()}
                  disabled={dataBusy !== null || selectedFiles.length === 0}
                >
                  {dataBusy === "import" ? (
                    <LoaderCircleIcon className="size-4 animate-spin" aria-hidden />
                  ) : (
                    <UploadIcon aria-hidden />
                  )}
                  Import {selectedFiles.length > 0 ? selectedFiles.length : ""} file
                  {selectedFiles.length === 1 ? "" : "s"}
                </Button>
                <span className="text-xs text-muted-foreground" aria-live="polite">
                  {selectedFiles.length > 0
                    ? selectedFiles.map((file) => file.name).join(", ")
                    : "No files selected"}
                </span>
              </div>

              <StatusMessage status={dataStatus} />
              {dataWarnings.length > 0 && (
                <ul className="space-y-1 rounded-md bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
                  {dataWarnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="surface-shadow gap-5 border-destructive/40 lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-destructive">
              <Trash2Icon className="size-5" aria-hidden />
              Danger zone
            </CardTitle>
            <CardDescription>
              Deleting your account permanently removes your profile, sessions, and notes.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1 space-y-1">
                <Label htmlFor="delete-password">Confirm with current password</Label>
                <PasswordInput
                  id="delete-password"
                  value={deletePassword}
                  onChange={(event) => setDeletePassword(event.target.value)}
                  autoComplete="current-password"
                />
              </div>
              <Button
                type="button"
                variant="destructive"
                onClick={() => void handleDeleteAccount()}
                disabled={deleteBusy}
              >
                {deleteBusy && (
                  <LoaderCircleIcon className="size-4 animate-spin" aria-hidden />
                )}
                Delete account
              </Button>
            </div>
            <div className="mt-3">
              <StatusMessage status={deleteStatus} />
            </div>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
