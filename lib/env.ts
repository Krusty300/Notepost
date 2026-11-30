import { z } from "zod";

// Server-only environment contract. Import this from server modules so a bad
// deployment fails fast with a clear message instead of breaking at runtime.
export const serverEnv = z
  .object({
    DATABASE_URL: z.url().refine((value) => value.startsWith("postgres"), {
      message: "DATABASE_URL must be a PostgreSQL connection string",
    }),
    BETTER_AUTH_SECRET: z
      .string()
      .min(32, "BETTER_AUTH_SECRET must be at least 32 characters"),
    BETTER_AUTH_URL: z.url(),
    NEXT_PUBLIC_APP_URL: z.url(),
    // Optional: enables the authenticated cron endpoint for scheduled jobs.
    CRON_SECRET: z.string().min(16).optional(),
    // Optional: signed webhook delivery for scheduled reminders.
    REMINDER_WEBHOOK_URL: z.url().optional(),
    REMINDER_WEBHOOK_SECRET: z.string().min(16).optional(),
    // Optional: Resend-style HTTP email API used for reminder delivery.
    EMAIL_API_URL: z.url().optional(),
    EMAIL_API_KEY: z.string().min(8).optional(),
    EMAIL_FROM: z.string().min(3).optional(),
  })
  .parse(process.env);
