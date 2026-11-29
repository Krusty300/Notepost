import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { TagsApp } from "./tags-app";
import { getTags } from "@/lib/tag-directory";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Manage tags",
  description: "Create, rename, merge, and delete the tags used by your notes.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function TagsPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  return (
    <TagsApp
      user={{ id: user.id, email: user.email }}
      initialTags={await getTags(user.id)}
    />
  );
}
