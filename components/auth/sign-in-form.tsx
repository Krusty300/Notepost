"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircleIcon,
  ArrowRightIcon,
  LoaderCircleIcon,
} from "lucide-react";
import { useForm, type FieldErrors } from "react-hook-form";
import { z } from "zod";

import { signIn } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/auth/password-input";

const signInSchema = z.object({
  email: z.string().min(1, "Email is required").email("That email doesn't look right"),
  password: z.string().min(1, "Password is required"),
});

type SignInValues = z.infer<typeof signInSchema>;

export function SignInForm() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors },
  } = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  });

  const validationSummary = [errors.email?.message, errors.password?.message]
    .filter(Boolean)
    .join(" ");

  function handleInvalid(invalid: FieldErrors<SignInValues>) {
    const first = (["email", "password"] as const).find((field) => invalid[field]);
    if (first) queueMicrotask(() => setFocus(first));
  }

  async function onSubmit(values: SignInValues) {
    setLoading(true);
    setError(null);

    try {
      const result = await signIn.email({
        email: values.email,
        password: values.password,
      });

      if (result.error) {
        setError(result.error.message ?? "Unable to sign in");
        return;
      }

      router.push("/notes");
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit, handleInvalid)} noValidate aria-busy={loading}>
      <Card className="surface-shadow w-full gap-5">
        <CardHeader>
          <CardTitle className="text-2xl tracking-tight">Welcome back</CardTitle>
          <CardDescription>
            Your thoughts are right where you left them. Pick one up.
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          <p aria-live="polite" aria-atomic="true" className="sr-only">
            {validationSummary}
          </p>

          {error && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              <AlertCircleIcon className="mt-0.5 size-3.5 shrink-0" />
              {error}
            </p>
          )}

          <div className="grid gap-2">
            <Label htmlFor="sign-in-email">Email</Label>
            <Input
              id="sign-in-email"
              type="email"
              placeholder="you@example.com"
              autoComplete="email"
              aria-invalid={!!errors.email}
              aria-describedby={errors.email ? "sign-in-email-error" : undefined}
              {...register("email")}
            />
            {errors.email && (
              <p id="sign-in-email-error" className="text-xs text-destructive">
                {errors.email.message}
              </p>
            )}
          </div>

          <div className="grid gap-2">
            <Label htmlFor="sign-in-password">Password</Label>
            <PasswordInput
              id="sign-in-password"
              placeholder="Enter your password"
              aria-invalid={!!errors.password}
              aria-describedby={errors.password ? "sign-in-password-error" : undefined}
              {...register("password")}
            />
            {errors.password && (
              <p id="sign-in-password-error" className="text-xs text-destructive">
                {errors.password.message}
              </p>
            )}
          </div>

          <Button type="submit" size="lg" disabled={loading} className="w-full">
            {loading ? (
              <LoaderCircleIcon className="size-4 animate-spin" />
            ) : (
              <ArrowRightIcon className="size-4" />
            )}
            {loading ? "Opening your notes..." : "Sign in"}
          </Button>
        </CardContent>

        <CardFooter className="justify-center text-sm text-muted-foreground">
          New here?{" "}
          <button
            type="button"
            onClick={() => router.push("/register")}
            className="ml-1 font-medium text-foreground underline-offset-4 hover:underline"
          >
            Create an account
          </button>
        </CardFooter>
      </Card>
    </form>
  );
}
