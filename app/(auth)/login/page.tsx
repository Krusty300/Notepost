import type { Metadata } from "next";
import { AuthFlipCard } from "@/components/auth/auth-flip-card";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to open your private notes workspace.",
  openGraph: {
    title: "Sign in · Notepost",
    description: "Sign in to open your private notes workspace.",
    url: "/login",
    type: "website",
  },
  robots: {
    index: false,
    follow: true,
  },
};

export default function LoginPage() {
  return <AuthFlipCard />;
}
