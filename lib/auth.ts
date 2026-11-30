import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { serverEnv } from "@/lib/env";
import { prisma } from "@/lib/prisma";

export const auth = betterAuth({
  appName: "Notepost",
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    autoSignIn: true,
  },
  user: {
    deleteUser: {
      enabled: true,
    },
  },
  trustedOrigins: [serverEnv.BETTER_AUTH_URL],
});
