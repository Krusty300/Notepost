import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getNotebooks } from "@/lib/notebook-query";
import { getCurrentUser } from "@/lib/session";

import { NotebooksApp } from "./notebooks-app";

export const metadata: Metadata = {
  title: "Manage notebooks",
  description: "Create, rename, and delete the notebooks used by your notes.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function NotebooksPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  return (
    <NotebooksApp
      user={{ id: user.id, email: user.email }}
      initialNotebooks={await getNotebooks(user.id)}
    />
  );
}
