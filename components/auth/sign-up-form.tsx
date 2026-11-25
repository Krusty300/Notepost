"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircleIcon,
  ArrowRightIcon,
  LoaderCircleIcon,
} from "lucide-react";
import { useForm, useWatch, type FieldErrors } from "react-hook-form";
import { z } from "zod";

import { signUp } from "@/lib/auth-client";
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
import { PasswordStrength } from "@/components/auth/password-strength";

const signUpSchema = z
  .object({
    name: z.string().min(2, "Tell us your name").max(40),
    email: z.string().min(1, "Email is required").email("That email doesn't look right"),
    password: z
      .string()
      .min(8, "At least 8 characters")
      .max(72, "Keep it under 72 characters")
      .regex(/[a-z]/, "Add a lowercase letter")
      .regex(/[A-Z]/, "Add an uppercase letter")
      .regex(/\d/, "Add a number")
      .regex(/[^A-Za-z0-9]/, "Add a symbol"),
    confirm: z.string().min(1, "Please repeat the password"),
  })
  .refine((values) => values.password === values.confirm, {
    message: "Passwords don't match",
    path: ["confirm"],
  });

type SignUpValues = z.infer<typeof signUpSchema>;

export function SignUpForm() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setFocus,
    control,
    formState: { errors },
  } = useForm<SignUpValues>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { name: "", email: "", password: "", confirm: "" },
  });

  const password = useWatch({ control, name: "password" }) ?? "";

  const validationSummary = [
    errors.name?.message,
    errors.email?.message,
    errors.password?.message,
    errors.confirm?.message,
  ]
    .filter(Boolean)
    .join(" ");

  function handleInvalid(invalid: FieldErrors<SignUpValues>) {
    const first = (["name", "email", "password", "confirm"] as const).find(
      (field) => invalid[field],
    );
    if (first) queueMicrotask(() => setFocus(first));
  }

  async function onSubmit(values: SignUpValues) {
    setLoading(true);
    setError(null);

    try {
      const result = await signUp.email({
        name: values.name,
        email: values.email,
        password: values.password,
      });

      if (result.error) {
        setError(result.error.message ?? "Unable to create account");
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
          <CardTitle className="text-2xl tracking-tight">Create your space</CardTitle>
          <CardDescription>
            A quiet home for drafts, reminders, and half-finished ideas.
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
            <Label htmlFor="sign-up-name">Name</Label>
            <Input
              id="sign-up-name"
              placeholder="Your name"
              autoComplete="name"
              aria-invalid={!!errors.name}
              aria-describedby={errors.name ? "sign-up-name-error" : undefined}
              {...register("name")}
            />
            {errors.name && (
              <p id="sign-up-name-error" className="text-xs text-destructive">
                {errors.name.message}
              </p>
            )}
          </div>

          <div className="grid gap-2">
            <Label htmlFor="sign-up-email">Email</Label>
            <Input
              id="sign-up-email"
              type="email"
              placeholder="you@example.com"
              autoComplete="email"
              aria-invalid={!!errors.email}
              aria-describedby={errors.email ? "sign-up-email-error" : undefined}
              {...register("email")}
            />
            {errors.email && (
              <p id="sign-up-email-error" className="text-xs text-destructive">
                {errors.email.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="sign-up-password">Password</Label>
              <PasswordInput
                id="sign-up-password"
                placeholder="8+ characters"
                autoComplete="new-password"
                aria-invalid={!!errors.password}
                aria-describedby={
                  errors.password
                    ? "sign-up-password-error sign-up-password-strength"
                    : "sign-up-password-strength"
                }
                {...register("password")}
              />
              {errors.password && (
                <p id="sign-up-password-error" className="text-xs text-destructive">
                  {errors.password.message}
                </p>
              )}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="sign-up-confirm">Confirm</Label>
              <PasswordInput
                id="sign-up-confirm"
                placeholder="Repeat it"
                autoComplete="new-password"
                aria-invalid={!!errors.confirm}
                aria-describedby={errors.confirm ? "sign-up-confirm-error" : undefined}
                {...register("confirm")}
              />
              {errors.confirm && (
                <p id="sign-up-confirm-error" className="text-xs text-destructive">
                  {errors.confirm.message}
                </p>
              )}
            </div>
          </div>

          <PasswordStrength password={password} id="sign-up-password-strength" />

          <Button type="submit" size="lg" disabled={loading} className="w-full">
            {loading ? (
              <LoaderCircleIcon className="size-4 animate-spin" />
            ) : (
              <ArrowRightIcon className="size-4" />
            )}
            {loading ? "Making your space..." : "Create account"}
          </Button>
        </CardContent>

        <CardFooter className="justify-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <button
            type="button"
            onClick={() => router.push("/login")}
            className="ml-1 font-medium text-foreground underline-offset-4 hover:underline"
          >
            Sign in
          </button>
        </CardFooter>
      </Card>
    </form>
  );
}
