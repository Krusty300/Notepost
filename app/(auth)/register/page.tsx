import type { Metadata } from "next";
import { AuthFlipCard } from "@/components/auth/auth-flip-card";

export const metadata: Metadata = {
  title: "Create account",
  description: "Create a free account and start capturing notes in one calm space.",
  openGraph: {
    title: "Create account · Notepost",
    description: "Create a free account and start capturing notes in one calm space.",
    url: "/register",
    type: "website",
  },
  robots: {
    index: false,
    follow: true,
  },
};

export default function RegisterPage() {
  return <AuthFlipCard />;
}
