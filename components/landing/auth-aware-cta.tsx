"use client";

import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";

import { useSession } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";

type AuthAwareCtaProps = {
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  className?: string;
  signedOutLabel?: string;
  signedInLabel?: string;
  signedOutHref?: string;
  signedInHref?: string;
  showArrow?: boolean;
};

export function AuthAwareCta({
  variant = "default",
  size = "default",
  className,
  signedOutLabel = "Create your space",
  signedInLabel = "Open your notes",
  signedOutHref = "/register",
  signedInHref = "/notes",
  showArrow = false,
}: AuthAwareCtaProps) {
  const { data: session } = useSession();
  const signedIn = Boolean(session?.user);

  return (
    <Button asChild variant={variant} size={size} className={className}>
      <Link href={signedIn ? signedInHref : signedOutHref}>
        {signedIn ? signedInLabel : signedOutLabel}
        {showArrow && <ArrowRightIcon />}
      </Link>
    </Button>
  );
}
