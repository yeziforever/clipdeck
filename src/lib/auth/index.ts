import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { headers } from "next/headers";
import { getDb, schema } from "@/db";

let cachedAuth: ReturnType<typeof createAuth> | null = null;

function createAuth() {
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
    baseURL: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
    emailAndPassword: {
      enabled: true,
      autoSignIn: true,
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
