import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { SettingsApp } from "@/components/settings-app";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Settings",
  description: "Manage your Notepost account, appearance, and backups.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function SettingsPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  return (
    <SettingsApp
      user={{
        id: user.id,
        name: user.name,
        email: user.email,
      }}
    />
  );
}
