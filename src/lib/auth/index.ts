import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { headers } from "next/headers";
import { getDb, schema } from "@/db";

let cachedAuth: ReturnType<typeof createAuth> | null = null;

function createAuth() {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  return betterAuth({
    database: drizzleAdapter(getDb(), {
      provider: "pg",
      schema: {
        user: schema.users,
        session: schema.sessions,
        account: schema.accounts,
        verification: schema.verifications,
      },
    }),
    secret:
      process.env.BETTER_AUTH_SECRET ??
      "dev-only-insecure-secret-change-in-production-32b",
    baseURL: appUrl,
    trustedOrigins: [
      appUrl,
      "http://localhost:3000",
      "https://*.onrender.com",
      "https://*.hf.space",
      "https://huggingface.co",
    ],
    emailAndPassword: {
      enabled: true,
      autoSignIn: true,
      minPasswordLength: 8,
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const cleanName = (user.name ?? "").trim();
            if (
              cleanName.length < 2 ||
              cleanName.length > 60 ||
              cleanName.includes("@")
            ) {
              throw new Error(
                "Name must be 2–60 characters and cannot be an email address."
              );
            }
            return { data: { ...user, name: cleanName } };
          },
        },
      },
    },
  });
}

export function getAuth() {
  if (!cachedAuth) {
    cachedAuth = createAuth();
  }
  return cachedAuth;
}

export async function getServerSession() {
  const reqHeaders = await headers();
  return getAuth().api.getSession({ headers: reqHeaders });
}
