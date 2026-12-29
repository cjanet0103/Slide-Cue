// @vitest-environment node
import { createRequire } from "node:module";
import { betterAuth } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import { expect, it } from "vitest";
import { authOptions } from "./auth";

// Through require: Vite doesn't know this newer built-in.
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as typeof import("node:sqlite");

it("keeps only who signed in, and nothing after they leave", async () => {
  const database = new DatabaseSync(":memory:");
  const options = { ...authOptions, database, secret: "a-secret-only-for-this-test-0123456789" };
  await (await getMigrations(options)).runMigrations();
  const { internalAdapter } = await betterAuth(options).$context;

  const made = await internalAdapter.createOAuthUser(
    { email: "a@example.com", name: "가나", emailVerified: true, image: "https://example.com/face.png" },
    { providerId: "google", accountId: "1", accessToken: "secret-a", refreshToken: "secret-r", idToken: "secret-i" },
  );
  const id = made!.user.id;
  await internalAdapter.createSession(id, false, { ipAddress: "1.2.3.4", userAgent: "Chrome" });

  const rows = () => ["user", "account", "session"].map((t) => database.prepare(`select * from "${t}"`).all());
  const stored = JSON.stringify(rows());
  expect(stored).toContain("a@example.com");
  for (const extra of ["face.png", "secret-", "1.2.3.4", "Chrome"]) expect(stored).not.toContain(extra);

  await internalAdapter.deleteUser(id);
  await internalAdapter.deleteUserSessions(id);
  expect(rows()).toEqual([[], [], []]);
});
