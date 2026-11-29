import type { ReactNode } from "react";

export default function NotesLayout({
  children,
  panel,
}: {
  children: ReactNode;
  panel?: ReactNode;
}) {
  return (
    <>
      {children}
      {panel}
    </>
  );
}
