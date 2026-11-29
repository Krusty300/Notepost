"use client";

import {
  isValidElement,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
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
import {
  AlertCircleIcon,
  CheckIcon,
  CopyIcon,
  InfoIcon,
  LightbulbIcon,
  LinkIcon,
} from "lucide-react";

import { ScrollSlider } from "@/components/ui/scroll-slider";
import { rehypeChecklistLines } from "@/lib/checklists";
import {
  CALLOUT_KINDS,
  CALLOUT_LABELS,
  rehypeNoteCallouts,
  type CalloutKind,
} from "@/lib/note-callouts";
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
    blockquote: [
      ...(defaultSchema.attributes?.blockquote ?? []),
      "dataNoteCallout",
      "dataNoteCalloutTitle",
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

function withoutNode<T extends { node?: unknown }>(props: T) {
  const { node, ...rest } = props;
  void node;
  return rest;
}

function childText(children: React.ReactNode): string {
  if (typeof children === "string" || typeof children === "number") {
    return String(children);
  }
  if (Array.isArray(children)) {
    return children.map(childText).join("");
  }
  if (isValidElement<{ children?: React.ReactNode }>(children)) {
    return childText(children.props.children);
  }
  return "";
}

function codeLanguage(children: React.ReactNode) {
  if (!isValidElement<{ className?: string }>(children)) return "";
  const match = /language-([\w+#.-]+)/.exec(children.props.className ?? "");
  return match?.[1] ?? "";
}

/** A sanitized code block with copy affordances and a themed horizontal rail. */
function CodeBlock({
  children,
  className,
  ...props
}: React.ComponentProps<"pre"> & { node?: unknown }) {
  const preProps = withoutNode(props);
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const language = codeLanguage(children);
  const code = childText(children).replace(/\n$/, "");

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  async function copyCode() {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard access can be blocked; the code remains selectable by hand.
    }
  }

  return (
    <div className="note-code-block group/code my-3 overflow-hidden rounded-xl border border-border bg-muted/40">
      <div className="flex min-h-8 items-center justify-between gap-2 border-b border-border/70 bg-muted/60 px-3 py-1">
        <span className="truncate font-sans text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          {language || "Text"}
        </span>
        <button
          type="button"
          data-note-code-copy=""
          aria-label={copied ? "Copied code" : "Copy code"}
          title={copied ? "Copied code" : "Copy code"}
          onClick={() => void copyCode()}
          className="inline-flex min-h-7 items-center gap-1 rounded-md px-2 text-[11px] text-muted-foreground transition hover:bg-background/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 motion-reduce:transition-none"
        >
          {copied ? (
            <CheckIcon className="size-3" aria-hidden />
          ) : (
            <CopyIcon className="size-3" aria-hidden />
          )}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <ScrollSlider asChild orientation="horizontal" size="sm">
        <pre {...preProps} className={cn("note-code-block-pre", className)}>
          {children}
        </pre>
      </ScrollSlider>
    </div>
  );
}

function CalloutIcon({ kind }: { kind: CalloutKind }) {
  if (kind === "warning") {
    return (
      <AlertCircleIcon
        className="mt-px size-3.5 shrink-0 text-warning"
        aria-hidden
      />
    );
  }
  if (kind === "tip") {
    return <LightbulbIcon className="mt-px size-3.5 shrink-0" aria-hidden />;
  }
  return <InfoIcon className="mt-px size-3.5 shrink-0" aria-hidden />;
}

function Callout({
  kind,
  title,
  children,
  ...props
}: React.ComponentProps<"blockquote"> & {
  kind: CalloutKind;
  title: string;
  node?: unknown;
}) {
  const blockquoteProps = withoutNode(props);
  return (
    <blockquote
      {...blockquoteProps}
      data-note-callout={kind}
      className={cn("note-callout", `note-callout-${kind}`, props.className)}
    >
      <p className="note-callout-title">
        <CalloutIcon kind={kind} />
        <span>{title}</span>
      </p>
      <div className="note-callout-body">{children}</div>
    </blockquote>
  );
}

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
        rehypeNoteCallouts,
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
      blockquote: ({ children, ...props }) => {
        const clean = withoutNode(props);
        const attributes = clean as Record<string, unknown>;
        const kind = CALLOUT_KINDS.find(
          (item) => item === attributes["data-note-callout"],
        );
        if (!kind) {
          return (
            <blockquote {...clean} className={cn("note-quote", clean.className)}>
              {children}
            </blockquote>
          );
        }
        const rawTitle = attributes["data-note-callout-title"];
        const title =
          typeof rawTitle === "string" && rawTitle.trim()
            ? rawTitle
            : CALLOUT_LABELS[kind];
        const calloutProps = { ...clean } as Record<string, unknown>;
        delete calloutProps["data-note-callout"];
        delete calloutProps["data-note-callout-title"];
        return (
          <Callout
            {...(calloutProps as React.ComponentProps<"blockquote">)}
            kind={kind}
            title={title}
          >
            {children}
          </Callout>
        );
      },
      details: ({ children, ...props }) => {
        const clean = withoutNode(props);
        return (
          <details {...clean} className={cn("note-collapsible", clean.className)}>
            {children}
          </details>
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
      pre: CodeBlock,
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
