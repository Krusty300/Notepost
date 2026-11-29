"use client";

import { useRef, type ChangeEvent } from "react";
import { ImagePlusIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

export type EditorMode = "write" | "preview" | "split";

type NoteEditorControlsProps = {
  mode: EditorMode;
  onModeChange: (mode: EditorMode) => void;
  onImageFiles: (files: File[]) => void;
  uploadingImage?: boolean;
};

const MODES: ReadonlyArray<{ value: EditorMode; label: string }> = [
  { value: "write", label: "Write" },
  { value: "preview", label: "Preview" },
  { value: "split", label: "Split" },
];

export function NoteEditorControls({
  mode,
  onModeChange,
  onImageFiles,
  uploadingImage = false,
}: NoteEditorControlsProps) {
  const imageInputRef = useRef<HTMLInputElement>(null);

  function handleImageChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    // Reset immediately so the same file can be selected again after a
    // failed upload or after it has been edited and re-attached.
    event.target.value = "";
    if (files.length > 0) onImageFiles(files);
  }

  return (
    <>
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
        multiple
        className="hidden"
        tabIndex={-1}
        onChange={handleImageChange}
      />
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => imageInputRef.current?.click()}
        disabled={uploadingImage}
        className="h-9 px-2 text-[11px] sm:h-7"
      >
        <ImagePlusIcon className="size-3.5" aria-hidden />
        {uploadingImage ? "Uploading..." : "Image"}
      </Button>
      <div
        role="group"
        aria-label="Editor mode"
        className="flex rounded-md border p-0.5"
      >
        {MODES.map((item) => (
          <Button
            key={item.value}
            type="button"
            size="sm"
            variant={mode === item.value ? "secondary" : "ghost"}
            aria-pressed={mode === item.value}
            onClick={() => onModeChange(item.value)}
            className="h-8 px-2 text-[11px] sm:h-6"
          >
            {item.label}
          </Button>
        ))}
      </div>
    </>
  );
}
