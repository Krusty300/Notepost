"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircleIcon,
  ArrowLeftIcon,
  DatabaseIcon,
  DownloadIcon,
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
import { ReminderNotifications } from "@/components/reminder-notifications";
import { ViewSwitcher } from "@/components/view-switcher";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { FormStatus } from "@/components/ui/form-status";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { ScrollSlider } from "@/components/ui/scroll-slider";
import { Separator } from "@/components/ui/separator";
import {
  changePassword,
  deleteUser,
  updateUser,
  useSession,
} from "@/lib/auth-client";
import {
  IMPORT_CONFLICT_STRATEGIES,
  type ImportConflictStrategy,
  type ImportPreviewResponse,
} from "@/lib/import-conflicts";
import { encodeImportStream } from "@/lib/import-stream";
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
import {
  BACKUP_LIMIT,
  SCHEDULED_BACKUP_LIMIT,
  type BackupMeta,
} from "@/lib/notes-shared";
import { cn } from "@/lib/utils";
import {
  VIEW_KINDS,
  VIEW_KIND_LABELS,
  useWorkspaceView,
} from "@/lib/view-store";

type Status = { type: "success" | "error"; text: string };

type SettingsAppProps = {
  user: {
    id: string;
    name?: string | null;
    email?: string | null;
  };
};

function StatusMessage({ status }: { status: Status | null }) {
  if (!status) return null;

  return (
    <FormStatus tone={status.type === "error" ? "error" : "success"}>
      {status.text}
    </FormStatus>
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

async function readStreamedBlob(response: Response): Promise<Blob> {
  if (!response.body) return response.blob();

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    length += value.byteLength;
  }

  const merged = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new Blob([merged], {
    type: response.headers.get("content-type") ?? "application/json",
  });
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

const CONFLICT_STRATEGY_LABELS: Record<
  ImportConflictStrategy,
  { label: string; help: string }
> = {
  skip: { label: "Skip conflicts", help: "Keep the notes you already have." },
  update: {
    label: "Update conflicts",
    help: "Overwrite matching notes with the imported version.",
  },
  rename: {
    label: "Import as copies",
    help: "Keep both notes by renaming the imported one.",
  },
};

type ParsedImport = {
  notes: ImportedNote[];
  notebooks: string[];
  images: NotesBackupImage[];
  warnings: string[];
};

async function readImportFiles(files: File[]): Promise<ParsedImport> {
  const notes: ImportedNote[] = [];
  const notebooks = new Set<string>();
  const images = new Map<string, NotesBackupImage>();
  const warnings: string[] = [];

  for (const file of files) {
    try {
      if (/\.zip$/i.test(file.name)) {
        const entries = unzipSync(new Uint8Array(await file.arrayBuffer()));
        const backupName = Object.keys(entries).find((name) =>
          name.toLowerCase().endsWith("notes-backup.json"),
        );

        if (backupName) {
          const backup = parseNotesBackup(strFromU8(entries[backupName]));
          notes.push(...backup.notes);

          for (const notebook of backup.notebooks) {
            notebooks.add(notebook);
          }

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

        for (const notebook of backup.notebooks) {
          notebooks.add(notebook);
        }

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

  for (const note of notes) {
    if (note.notebook) notebooks.add(note.notebook);
  }

  if (notes.length === 0) {
    throw new Error(
      warnings.join(" ") || "No notes were found in the selected files.",
    );
  }

  if (notes.length > MAX_IMPORT_NOTES) {
    throw new Error(`You can import at most ${MAX_IMPORT_NOTES} notes at once.`);
  }

  if (images.size > MAX_IMPORT_IMAGES) {
    throw new Error(`You can import at most ${MAX_IMPORT_IMAGES} images at once.`);
  }

  return {
    notes,
    notebooks: Array.from(notebooks),
    images: Array.from(images.values()),
    warnings,
  };
}

export function SettingsApp({ user }: SettingsAppProps) {
  const router = useRouter();
  const { refetch } = useSession();
  const workspaceView = useWorkspaceView(user.id);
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
  const [conflictStrategy, setConflictStrategy] =
    useState<ImportConflictStrategy>("skip");
  const [pendingImport, setPendingImport] = useState<ParsedImport | null>(null);
  const [importPreview, setImportPreview] =
    useState<ImportPreviewResponse | null>(null);
  const [dataStatus, setDataStatus] = useState<Status | null>(null);
  const [dataWarnings, setDataWarnings] = useState<string[]>([]);
  const [dataBusy, setDataBusy] = useState<string | null>(null);

  const [images, setImages] = useState<NoteImageMeta[]>([]);
  const [imagesLoaded, setImagesLoaded] = useState(false);
  const [imageBusyId, setImageBusyId] = useState<string | null>(null);
  const [imageStatus, setImageStatus] = useState<Status | null>(null);
  const [orphanCount, setOrphanCount] = useState(0);
  const [orphanBytes, setOrphanBytes] = useState(0);
  const [cleanupBusy, setCleanupBusy] = useState(false);

  const [backups, setBackups] = useState<BackupMeta[]>([]);
  const [backupsLoaded, setBackupsLoaded] = useState(false);
  const [cronConfigured, setCronConfigured] = useState(false);
  const [backupBusy, setBackupBusy] = useState<string | null>(null);
  const [backupStatus, setBackupStatus] = useState<Status | null>(null);

  const [deletePassword, setDeletePassword] = useState("");
  const [deleteStatus, setDeleteStatus] = useState<Status | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const currentOutcome = importPreview?.outcomes[conflictStrategy];

  useEffect(() => {
    let active = true;

    fetch("/api/images")
      .then((response) => {
        if (!response.ok) throw new Error("Could not load your images.");
        return response.json() as Promise<{
          images: NoteImageMeta[];
          orphanCount?: number;
          orphanBytes?: number;
        }>;
      })
      .then((data) => {
        if (!active) return;
        setImages(data.images);
        setOrphanCount(data.orphanCount ?? 0);
        setOrphanBytes(data.orphanBytes ?? 0);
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

  const loadBackups = useCallback(async () => {
    const response = await fetch("/api/backups");

    if (!response.ok) throw new Error("Could not load your backups.");

    const data = (await response.json()) as {
      backups: BackupMeta[];
      cronConfigured: boolean;
    };
    setBackups(data.backups);
    setCronConfigured(data.cronConfigured);
    setBackupsLoaded(true);
  }, []);

  useEffect(() => {
    let active = true;

    fetch("/api/backups")
      .then((response) => {
        if (!response.ok) throw new Error("Could not load your backups.");
        return response.json() as Promise<{
          backups: BackupMeta[];
          cronConfigured: boolean;
        }>;
      })
      .then((data) => {
        if (!active) return;
        setBackups(data.backups);
        setCronConfigured(data.cronConfigured);
        setBackupsLoaded(true);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setBackupsLoaded(true);
        setBackupStatus({
          type: "error",
          text:
            error instanceof Error ? error.message : "Could not load your backups.",
        });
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

  async function handleCleanupOrphans() {
    if (cleanupBusy || imageBusyId !== null || orphanCount === 0) return;

    setCleanupBusy(true);
    setImageStatus(null);

    try {
      const response = await fetch("/api/images/orphans", { method: "POST" });
      const result = (await response.json().catch(() => ({}))) as {
        error?: string;
        deleted?: number;
        bytes?: number;
      };

      if (!response.ok) {
        throw new Error(result.error ?? "Could not clean up unused images.");
      }

      setOrphanCount(0);
      setOrphanBytes(0);
      setImageStatus({
        type: "success",
        text: `Removed ${result.deleted ?? 0} unused image${result.deleted === 1 ? "" : "s"} (${formatBytes(result.bytes ?? 0)}).`,
      });
    } catch (error) {
      setImageStatus({
        type: "error",
        text:
          error instanceof Error ? error.message : "Could not clean up unused images.",
      });
    } finally {
      setCleanupBusy(false);
    }
  }

  async function handleCreateBackup() {
    setBackupBusy("create");
    setBackupStatus(null);

    try {
      const response = await fetch("/api/backups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: "Manual backup" }),
      });
      const result = (await response.json().catch(() => ({}))) as {
        error?: string;
        backup?: BackupMeta;
      };

      if (!response.ok) {
        throw new Error(result.error ?? "Could not create a backup.");
      }

      await loadBackups();
      setBackupStatus({ type: "success", text: "Backup saved to your account." });
    } catch (error) {
      setBackupStatus({
        type: "error",
        text: error instanceof Error ? error.message : "Could not create a backup.",
      });
    } finally {
      setBackupBusy(null);
    }
  }

  async function handleDownloadBackup(backup: BackupMeta) {
    if (backupBusy !== null) return;

    setBackupBusy(backup.id);
    setBackupStatus(null);

    try {
      const response = await fetch(`/api/backups/${backup.id}`);

      if (!response.ok) {
        const result = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(result.error ?? "Could not download that backup.");
      }

      downloadBlob(
        await readStreamedBlob(response),
        `notes-backup-${backup.createdAt.slice(0, 10)}.json`,
      );
      setBackupStatus({ type: "success", text: "Backup downloaded." });
    } catch (error) {
      setBackupStatus({
        type: "error",
        text: error instanceof Error ? error.message : "Could not download that backup.",
      });
    } finally {
      setBackupBusy(null);
    }
  }

  async function handleDeleteBackup(backup: BackupMeta) {
    if (backupBusy !== null) return;
    if (!window.confirm("Delete this saved backup? This cannot be undone.")) {
      return;
    }

    setBackupBusy(backup.id);
    setBackupStatus(null);

    try {
      const response = await fetch(`/api/backups/${backup.id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const result = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(result.error ?? "Could not delete that backup.");
      }

      await loadBackups();
      setBackupStatus({ type: "success", text: "Backup deleted." });
    } catch (error) {
      setBackupStatus({
        type: "error",
        text: error instanceof Error ? error.message : "Could not delete that backup.",
      });
    } finally {
      setBackupBusy(null);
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

    return parseNotesBackup(await (await readStreamedBlob(response)).text());
  }

  async function handleJsonExport() {
    setDataBusy("json");
    setDataStatus(null);

    try {
      const response = await fetch("/api/notes/export");

      if (!response.ok) throw new Error("Could not export your notes.");

      downloadBlob(
        await readStreamedBlob(response),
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

  async function handlePreviewImport() {
    if (selectedFiles.length === 0) return;

    if (
      importMode === "replace" &&
      !window.confirm(
        "Replace all current notes and images? This permanently deletes your existing notes and uploaded images before importing.",
      )
    ) {
      return;
    }

    setDataBusy("preview");
    setDataStatus(null);
    setDataWarnings([]);
    setPendingImport(null);
    setImportPreview(null);

    try {
      const parsed = await readImportFiles(selectedFiles);
      const response = await fetch("/api/notes/import/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: importMode,
          conflictStrategy,
          notebooks: parsed.notebooks,
          notes: parsed.notes,
          images: parsed.images,
        }),
      });
      const result = (await response.json().catch(() => ({}))) as {
        error?: string;
      } & Partial<ImportPreviewResponse>;

      if (!response.ok) {
        throw new Error(result.error ?? "Could not preview this import.");
      }
      if (!result.total || !result.outcomes) {
        throw new Error("The import preview was incomplete.");
      }

      const preview = result as ImportPreviewResponse;
      setPendingImport(parsed);
      setImportPreview(preview);
      setDataWarnings(parsed.warnings);
      setDataStatus({
        type: "success",
        text: `Preview ready: ${preview.total} note${preview.total === 1 ? "" : "s"}, ${preview.imageCount} image${preview.imageCount === 1 ? "" : "s"}, and ${preview.conflicts.length} conflict${preview.conflicts.length === 1 ? "" : "s"}. Review before importing.`,
      });
    } catch (error) {
      setDataStatus({
        type: "error",
        text:
          error instanceof Error ? error.message : "Could not preview this import.",
      });
    } finally {
      setDataBusy(null);
    }
  }

  function handleCancelImport() {
    setPendingImport(null);
    setImportPreview(null);
    setDataStatus(null);
    setDataWarnings([]);
  }

  async function handleConfirmImport() {
    if (!pendingImport) return;

    setDataBusy("import");
    setDataStatus(null);

    try {
      const useStream =
        pendingImport.notes.length > 50 || pendingImport.images.length > 5;
      let response: Response;

      if (useStream) {
        const init: RequestInit & { duplex?: "half" } = {
          method: "POST",
          headers: { "Content-Type": "application/x-ndjson" },
          body: encodeImportStream(
            {
              mode: importMode,
              conflictStrategy,
              notebooks: pendingImport.notebooks,
            },
            pendingImport.images,
            pendingImport.notes,
          ),
          duplex: "half",
        };
        response = await fetch("/api/notes/import/stream", init);
      } else {
        response = await fetch("/api/notes/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: importMode,
            conflictStrategy,
            notebooks: pendingImport.notebooks,
            notes: pendingImport.notes,
            images: pendingImport.images,
          }),
        });
      }

      const result = (await response.json().catch(() => ({}))) as {
        error?: string;
        imported?: number;
        importedImages?: number;
        created?: number;
        updated?: number;
        skipped?: number;
        renamed?: number;
      };

      if (!response.ok) {
        throw new Error(result.error ?? "Could not import your notes.");
      }

      const imported = result.imported ?? pendingImport.notes.length;
      const importedImages = result.importedImages ?? pendingImport.images.length;
      const details = [
        `${result.created ?? imported} created`,
        `${result.updated ?? 0} updated`,
        `${result.skipped ?? 0} skipped`,
        `${result.renamed ?? 0} renamed`,
      ].join(", ");

      setDataStatus({
        type: "success",
        text: `Imported ${imported} note${imported === 1 ? "" : "s"} and ${importedImages} image${importedImages === 1 ? "" : "s"} (${details})${useStream ? " via streamed batches." : "."}`,
      });
      setDataWarnings(pendingImport.warnings);
      setPendingImport(null);
      setImportPreview(null);
      setSelectedFiles([]);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (error) {
      setDataStatus({
        type: "error",
        text: error instanceof Error ? error.message : "Import failed.",
      });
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
    <main
      id="main-content"
      className="mx-auto max-w-5xl py-10 pr-[calc(1rem+var(--safe-right))] pl-[calc(1rem+var(--safe-left))] sm:pr-[calc(1.5rem+var(--safe-right))] sm:pl-[calc(1.5rem+var(--safe-left))]"
    >
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="-ml-3 mb-3 min-h-11"
          >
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
        <div className="flex flex-wrap items-center justify-end gap-2">
          <ViewSwitcher userId={user.id} />
          <p className="min-w-0 break-all rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground">
            {user.email ?? "Signed in"}
          </p>
        </div>
      </header>

      <div className="grid min-w-0 gap-6 [&>*]:min-w-0 lg:grid-cols-2">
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
              <Button type="submit" disabled={profileBusy} className="min-h-11">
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

        <Card className="surface-shadow gap-5">
          <CardHeader>
            <CardTitle>Browser reminders</CardTitle>
            <CardDescription>
              Show desktop notifications for due reminders while Notepost is open.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ReminderNotifications
              userId={user.id}
              notes={[]}
              variant="settings"
            />
          </CardContent>
        </Card>

        <Card className="surface-shadow gap-5">
          <CardHeader>
            <CardTitle>Workspace view</CardTitle>
            <CardDescription>
              The view shown when you open your notes on this device.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <Label htmlFor="default-view">Default view</Label>
            {workspaceView.hydrated ? (
              <Combobox
                id="default-view"
                label="Default view"
                aria-describedby="default-view-help"
                options={VIEW_KINDS.map((kind) => ({
                  value: kind,
                  label: VIEW_KIND_LABELS[kind],
                }))}
                value={workspaceView.state.defaultKind}
                onValueChange={(value) =>
                  workspaceView.setDefaultView(
                    value as (typeof workspaceView.state)["defaultKind"],
                  )
                }
              />
            ) : (
              <div
                aria-hidden
                className="h-11 animate-pulse rounded-lg border bg-card/60"
              />
            )}
            <p
              id="default-view-help"
              className="text-[11px] text-muted-foreground"
            >
              Views and saved layouts are stored in this browser.
            </p>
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
              <Button type="submit" disabled={passwordBusy} className="min-h-11">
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
              <p role="status" className="py-8 text-sm text-muted-foreground">
                Loading images...
              </p>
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
                      loading="lazy"
                      unoptimized
                      className="size-14 shrink-0 rounded-lg object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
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
                      className="size-11 shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2Icon className="size-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
            <div className="rounded-lg border border-dashed p-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium">Unused images</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {orphanCount} image{orphanCount === 1 ? "" : "s"} ·{" "}
                    {formatBytes(orphanBytes)} · images in active notes, trash,
                    or version history are kept.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleCleanupOrphans()}
                  disabled={orphanCount === 0 || cleanupBusy || imageBusyId !== null}
                  className="min-h-11"
                >
                  {cleanupBusy && (
                    <LoaderCircleIcon className="size-4 animate-spin" aria-hidden />
                  )}
                  Clean up
                </Button>
              </div>
            </div>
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
                className="min-h-11"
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
                className="min-h-11"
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
                <Select
                  id="import-mode"
                  value={importMode}
                  onChange={(event) =>
                    setImportMode(event.target.value as "merge" | "replace")
                  }
                  className="h-11 px-3"
                >
                  <option value="merge">Add to existing notes</option>
                  <option value="replace">Replace all notes</option>
                </Select>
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
                  disabled={dataBusy !== null || pendingImport !== null}
                  aria-describedby="import-files-help"
                  className="min-h-11"
                />
                <p id="import-files-help" className="text-[11px] text-muted-foreground">
                  JSON and ZIP backups restore uploaded images. Markdown frontmatter can set title, tags, notebook, pinned, createdAt, updatedAt, and deletedAt. Up to {MAX_IMPORT_NOTES} notes and {MAX_IMPORT_IMAGES} images per import.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {pendingImport ? (
                  <>
                    <Button
                      type="button"
                      onClick={() => void handleConfirmImport()}
                      disabled={dataBusy !== null}
                      className="min-h-11"
                    >
                      {dataBusy === "import" ? (
                        <LoaderCircleIcon className="size-4 animate-spin" aria-hidden />
                      ) : (
                        <UploadIcon aria-hidden />
                      )}
                      Confirm import
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleCancelImport}
                      disabled={dataBusy !== null}
                      className="min-h-11"
                    >
                      Cancel
                    </Button>
                  </>
                ) : (
                  <Button
                    type="button"
                    onClick={() => void handlePreviewImport()}
                    disabled={dataBusy !== null || selectedFiles.length === 0}
                    className="min-h-11"
                  >
                    {dataBusy === "preview" ? (
                      <LoaderCircleIcon className="size-4 animate-spin" aria-hidden />
                    ) : (
                      <UploadIcon aria-hidden />
                    )}
                    Preview {selectedFiles.length > 0 ? selectedFiles.length : ""} file
                    {selectedFiles.length === 1 ? "" : "s"}
                  </Button>
                )}
                <span className="text-xs text-muted-foreground" aria-live="polite">
                  {selectedFiles.length > 0
                    ? selectedFiles.map((file) => file.name).join(", ")
                    : "No files selected"}
                </span>
              </div>

              {pendingImport && importPreview && (
                <div
                  className="space-y-4 rounded-xl border bg-muted/30 p-4"
                  aria-labelledby="import-preview-title"
                >
                  <div>
                    <p id="import-preview-title" className="text-sm font-semibold">
                      Import preview
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {importPreview.total} note
                      {importPreview.total === 1 ? "" : "s"} · {importPreview.imageCount} image
                      {importPreview.imageCount === 1 ? "" : "s"} · {importPreview.conflicts.length} title
                      conflict{importPreview.conflicts.length === 1 ? "" : "s"}. Nothing changes until you confirm.
                    </p>
                  </div>

                  <fieldset disabled={dataBusy !== null}>
                    <legend className="text-xs font-medium">Conflict handling</legend>
                    <div className="mt-2 grid gap-2 sm:grid-cols-3">
                      {IMPORT_CONFLICT_STRATEGIES.map((strategy) => (
                        <label
                          key={strategy}
                          htmlFor={`conflict-${strategy}`}
                          className={cn(
                            "flex min-h-11 cursor-pointer gap-2 rounded-lg border p-3 text-xs",
                            conflictStrategy === strategy
                              ? "border-surface-accent bg-background"
                              : "bg-background/40",
                          )}
                        >
                          <input
                            id={`conflict-${strategy}`}
                            type="radio"
                            name="conflict-strategy"
                            value={strategy}
                            checked={conflictStrategy === strategy}
                            onChange={() => setConflictStrategy(strategy)}
                            className="mt-0.5 accent-[var(--surface-accent)]"
                          />
                          <span>
                            <span className="block font-medium">
                              {CONFLICT_STRATEGY_LABELS[strategy].label}
                            </span>
                            <span className="mt-0.5 block text-muted-foreground">
                              {CONFLICT_STRATEGY_LABELS[strategy].help}
                            </span>
                            <span className="mt-1 block text-muted-foreground">
                              {importPreview.outcomes[strategy].createCount} created ·{" "}
                              {importPreview.outcomes[strategy].updateCount} updated ·{" "}
                              {importPreview.outcomes[strategy].skippedCount} skipped ·{" "}
                              {importPreview.outcomes[strategy].renamedCount} renamed
                            </span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  {importPreview.conflicts.length > 0 && (
                    <div>
                      <p className="text-xs font-medium">
                        Matching titles ({importPreview.conflicts.length})
                      </p>
                      <ScrollSlider
                        as="ul"
                        size="sm"
                        className="mt-1 max-h-28 space-y-1 overflow-y-auto text-xs text-muted-foreground"
                      >
                        {importPreview.conflicts.slice(0, 12).map((conflict, index) => (
                          <li key={`${conflict.index}-${conflict.title}`}>
                            {index + 1}. {conflict.title || "Untitled note"}
                            {conflict.existingId ? "" : " (duplicate in file)"}
                          </li>
                        ))}
                        {importPreview.conflicts.length > 12 && (
                          <li>…and {importPreview.conflicts.length - 12} more</li>
                        )}
                      </ScrollSlider>
                    </div>
                  )}

                  {currentOutcome && (
                    <p className="text-xs text-muted-foreground" role="status">
                      With this choice: {currentOutcome.createCount} created, {currentOutcome.updateCount} updated, {currentOutcome.skippedCount} skipped, {currentOutcome.renamedCount} renamed.
                    </p>
                  )}
                </div>
              )}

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

        <Card className="surface-shadow gap-5 lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DatabaseIcon className="size-5 text-surface-accent" aria-hidden />
              Backups
            </CardTitle>
            <CardDescription>
              Saved snapshots include notes in trash and their images. Up to{" "}
              {BACKUP_LIMIT} snapshots are kept per account.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
              <div>
                <p className="text-sm font-medium">Scheduled backups</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {cronConfigured
                    ? `Cron is configured. The newest ${SCHEDULED_BACKUP_LIMIT} scheduled snapshots are retained.`
                    : "Set CRON_SECRET and call /api/cron/backups on a schedule to enable automated snapshots."}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleCreateBackup()}
                disabled={backupBusy !== null}
                className="min-h-11"
              >
                {backupBusy === "create" ? (
                  <LoaderCircleIcon className="size-4 animate-spin" aria-hidden />
                ) : (
                  <DatabaseIcon aria-hidden />
                )}
                Create backup now
              </Button>
            </div>

            {!backupsLoaded ? (
              <p role="status" className="py-8 text-sm text-muted-foreground">
                Loading backups...
              </p>
            ) : backups.length === 0 ? (
              <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
                No saved backups yet. Create one before a major import or cleanup.
              </p>
            ) : (
              <ul className="space-y-2">
                {backups.map((backup) => (
                  <li
                    key={backup.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background/50 p-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium">
                        {backup.label ||
                          (backup.source === "scheduled"
                            ? "Scheduled backup"
                            : "Manual backup")}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {backup.createdAt.slice(0, 10)} · {backup.notes} note
                        {backup.notes === 1 ? "" : "s"} · {backup.images} image
                        {backup.images === 1 ? "" : "s"} · {formatBytes(backup.size)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => void handleDownloadBackup(backup)}
                        disabled={backupBusy !== null}
                        aria-label={`Download backup from ${backup.createdAt.slice(0, 10)}`}
                        className="min-h-11"
                      >
                        <DownloadIcon aria-hidden />
                        Download
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => void handleDeleteBackup(backup)}
                        disabled={backupBusy !== null}
                        aria-label={`Delete backup from ${backup.createdAt.slice(0, 10)}`}
                        className="size-11 text-destructive hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2Icon className="size-4" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <StatusMessage status={backupStatus} />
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
                className="min-h-11"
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
