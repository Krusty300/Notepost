"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Markdown, {
  defaultUrlTransform,
  type Components,
} from "react-markdown";
import rehypeSanitize, {
  defaultSchema,
  type Options as Schema,
} from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import type { PluggableList } from "unified";
import { CheckIcon, LinkIcon } from "lucide-react";

import { ScrollSlider } from "@/components/ui/scroll-slider";
import { rehypeChecklistLines } from "@/lib/checklists";
import { rehypeFindMatches } from "@/lib/note-find";
import { rehypeNoteHeadingIds } from "@/lib/note-toc";
import { rehypeWikiLinks, type WikiLinkMap } from "@/lib/wiki-links";
import { cn } from "@/lib/utils";

const markdownSchema: Schema = {
  ...defaultSchema,
  // Keep generated heading IDs identical to the ones from `buildNoteToc`.
  clobberPrefix: "",
  tagNames: [...(defaultSchema.tagNames ?? []), "mark"],
  attributes: {
    ...defaultSchema.attributes,
    a: [
      ...(defaultSchema.attributes?.a ?? []),
      ["className", "note-wiki-link"],
      "dataNoteLink",
    ],
    h1: [...(defaultSchema.attributes?.h1 ?? []), "id"],
    h2: [...(defaultSchema.attributes?.h2 ?? []), "id"],
    h3: [...(defaultSchema.attributes?.h3 ?? []), "id"],
    input: [
      ...(defaultSchema.attributes?.input ?? []),
      ["checked", true],
      "dataChecklistLine",
    ],
    mark: [
      ["className", "note-find-match"],
      "dataNoteFindMatch",
    ],
  },
};

type HeadingProps = {
  children?: React.ReactNode;
  className?: string;
  id?: string;
  node?: { properties?: { id?: unknown } };
};

type AnyHeadingProps = HeadingProps & Record<string, unknown>;

function Heading({ level, ...props }: AnyHeadingProps & { level: 1 | 2 | 3 }) {
  const { children, className, id, node, ...rest } = props;
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nodeId =
    node && typeof node.properties?.id === "string"
      ? node.properties.id
      : undefined;
  const headingId = id ?? nodeId;

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  async function copyHeadingLink() {
    if (!headingId || typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.hash = headingId;

    try {
      await navigator.clipboard.writeText(url.toString());
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard access can be blocked; the heading link still works by hand.
    }
  }

  const Tag = `h${level}` as "h1" | "h2" | "h3";

  return (
    <Tag
      {...rest}
      id={headingId}
      className={cn("group relative scroll-mt-24", className)}
    >
      {children}
      <button
        type="button"
        data-note-heading-link=""
        aria-label={copied ? "Copied heading link" : "Copy link to heading"}
        title={copied ? "Copied heading link" : "Copy link to heading"}
        onClick={() => void copyHeadingLink()}
        className="ml-2 inline-flex size-6 translate-y-px items-center justify-center rounded-md align-middle text-muted-foreground opacity-0 transition hover:bg-muted hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 group-hover:opacity-100 motion-reduce:transition-none"
      >
        {copied ? (
          <CheckIcon className="size-3.5" aria-hidden />
        ) : (
          <LinkIcon className="size-3.5" aria-hidden />
        )}
      </button>
    </Tag>
  );
}

const H1 = (props: HeadingProps) => <Heading level={1} {...props} />;
const H2 = (props: HeadingProps) => <Heading level={2} {...props} />;
const H3 = (props: HeadingProps) => <Heading level={3} {...props} />;

type ChecklistMode = {
  disabled?: boolean;
  onToggle: (line: number, checked: boolean) => void;
};

function TaskCheckbox({
  checklist,
  node,
  ...props
}: React.ComponentProps<"input"> & {
  checklist?: ChecklistMode;
  node?: {
    position?: { start?: { line?: number } };
    properties?: Record<string, unknown>;
  };
}) {
  // Sanitization removes `position`; the line is copied to a data property by
  // `rehypeChecklistLines` before that happens.
  const annotatedLine =
    typeof node?.properties?.dataChecklistLine === "number"
      ? node.properties.dataChecklistLine
      : undefined;
  const line = annotatedLine ?? node?.position?.start?.line;
  const checked = Boolean(props.checked);

  if (!checklist || !line) {
    return (
      <input
        {...props}
        type="checkbox"
        checked={checked}
        disabled
        data-checklist-line={line}
        aria-label={`Checklist item${line ? ` ${line}` : ""}`}
        className={cn("note-checkbox", props.className)}
      />
    );
  }

  return (
    <input
      {...props}
      type="checkbox"
      checked={checked}
      disabled={checklist.disabled}
      data-checklist-line={line}
      aria-label={`Checklist item ${line}`}
      onChange={(event) => checklist.onToggle(line, event.currentTarget.checked)}
      className={cn("note-checkbox", props.className)}
    />
  );
}

type MarkdownPreviewProps = {
  content: string;
  className?: string;
  /** Apply themed scrollbars when the preview has its own height limit. */
  scrollSlider?: boolean;
  /** Wraps rendered matches in `<mark>` for find-in-note. */
  highlight?: string;
  /** Opt-in interactive GFM task lists, keyed by source line. */
  checklist?: ChecklistMode;
  /** Server-resolved `[[Note title]]` targets, keyed by normalized title. */
  wikiLinks?: WikiLinkMap;
  /** Keep panel wiki links soft; full-page links must bypass the interceptor. */
  wikiLinksSoft?: boolean;
};

export function MarkdownPreview({
  content,
  className,
  scrollSlider = false,
  highlight = "",
  checklist,
  wikiLinks,
  wikiLinksSoft = false,
}: MarkdownPreviewProps) {
  const normalizedHighlight = highlight.trim();

  const rehypePlugins = useMemo(
    () =>
      [
        rehypeNoteHeadingIds,
        rehypeChecklistLines,
        ...(wikiLinks && Object.keys(wikiLinks).length > 0
          ? [[rehypeWikiLinks, wikiLinks] as const]
          : []),
        ...(normalizedHighlight
          ? [[rehypeFindMatches, normalizedHighlight] as const]
          : []),
        [rehypeSanitize, markdownSchema],
      ] as PluggableList,
    [normalizedHighlight, wikiLinks],
  );

  const previewComponents = useMemo<Components>(
    () => ({
      a: ({ children, href, ...props }) => {
        const wiki = (props as Record<string, unknown>)["data-note-link"];
        if (wiki !== undefined && href?.startsWith("/notes/")) {
          const className =
            "note-wiki-link font-medium text-surface-accent underline decoration-surface-accent/40 underline-offset-2 hover:decoration-surface-accent";
          if (wikiLinksSoft) {
            return (
              <Link href={href} className={className}>
                {children}
              </Link>
            );
          }
          return (
            <a href={href} className={className}>
              {children}
            </a>
          );
        }
        return (
          <a href={href} target="_blank" rel="noopener noreferrer nofollow">
            {children}
          </a>
        );
      },
      h1: H1,
      h2: H2,
      h3: H3,
      img: ({ alt, src }) => (
        // Sanitized Markdown images can be numerous, so defer them like note covers.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt ?? ""} loading="lazy" decoding="async" />
      ),
      input: (props) => <TaskCheckbox {...props} checklist={checklist} />,
    }),
    [checklist, wikiLinksSoft],
  );

  if (!content.trim()) {
    const empty = (
      <p className={cn("text-sm text-muted-foreground", className)}>
        Nothing to preview yet.
      </p>
    );
    return scrollSlider ? (
      <ScrollSlider asChild orientation="both" size="sm">
        {empty}
      </ScrollSlider>
    ) : (
      empty
    );
  }

  const preview = (
    <div
      aria-label="Markdown preview"
      className={cn("markdown-preview", className)}
    >
      <Markdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={rehypePlugins}
        urlTransform={defaultUrlTransform}
        components={previewComponents}
      >
        {content}
      </Markdown>
    </div>
  );

  return scrollSlider ? (
    <ScrollSlider asChild orientation="both" size="sm">
      {preview}
    </ScrollSlider>
  ) : (
    preview
  );
}
