/**
 * Login (PRD §4.6), server only. The server keeps who signed in and nothing about their talks:
 * the hooks below drop everything Google and the browser send along that we have no use for.
 */
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { Pool } from "pg";
import { SITE_URL } from "./site";

export const authOptions = {
  appName: "SlideCue",
  baseURL: process.env.NODE_ENV === "production" ? SITE_URL : "http://localhost:3000",
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID ?? "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      // On a shared computer, let them choose whose account it is.
      prompt: "select_account",
    },
  },
  user: { deleteUser: { enabled: true } },
  account: { updateAccountOnSignIn: false },
  onAPIError: { errorURL: "/app" },
  databaseHooks: {
    user: { create: { before: async () => ({ data: { image: null } }) } },
    session: { create: { before: async () => ({ data: { ipAddress: null, userAgent: null } }) } },
    account: {
      create: {
        before: async () => ({
          data: { accessToken: null, refreshToken: null, idToken: null, accessTokenExpiresAt: null, refreshTokenExpiresAt: null },
        }),
      },
    },
  },
} satisfies BetterAuthOptions;

export const database = new Pool({ connectionString: process.env.DATABASE_URL, max: 3 });

export const auth = betterAuth({
  ...authOptions,
  database,
});
