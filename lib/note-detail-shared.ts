/** Serializable data shared by the note detail server loaders and client view. */

export type NoteDetailLink = {
  id: string;
  title: string;
};

export type NoteDetailReference = NoteDetailLink & {
  reason: "notebook" | "tag" | "backlink";
  /** Attached image ids used to render a compact thumbnail. */
  imageIds: string[];
  /** Alt text for the first attached image, when the note provides it. */
  imageAlt?: string;
};

export type NoteDetailPagerScope = "notebook" | "all";
