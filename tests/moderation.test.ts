import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { z } from "zod";
import * as clientIpModule from "../lib/client-ip";
import * as dashboardUrls from "../lib/dashboard-urls";
import * as sessionCookies from "../lib/session-cookies";
import { TEMPLATES } from "../app/admin/emailTemplates";

// Run the project's server functions with in-memory dependencies. No cookies,
// provider credentials, network, or persistent database are needed.
function isolated<T>(path: string, overrides: Record<string, unknown>): T {
  const output = ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const modules: Record<string, unknown> = {
    "@/lib/session-cookies": sessionCookies, "@/lib/dashboard-urls": dashboardUrls, "./dashboard-urls": dashboardUrls, zod: { z }, "next/cache": { revalidatePath() {} }, "@/lib/revalidate-boards": { revalidateBoards() {} }, ...overrides,
  };
  const exports = {};
  new Function("exports", "require", "process", output.outputText)(
    exports, (key: string) => modules[key], { env: { RESEND_API_KEY: "fixture" } },
  );
  return exports as T;
}

function setup() {
  const account = { id: "maker", role: "MAKER", email: "maker@example.test" };
  const cutoff = new Date("2026-09-01");
  const old = new Date("2026-08-01");
  const fresh = new Date("2026-10-01");
  let admin = true;
  let setting: { value: unknown; updatedAt: Date } | null = null;
  const revocations: string[] = [];
  const db = {
    user: { findUnique: async () => account },
    session: {
      deleteMany: async ({ where }: { where: { userId: string } }) => revocations.push(where.userId),
      findFirst: async () => ({ user: account, createdAt: old }),
    },
    appSetting: {
      findUnique: async () => setting,
      upsert: async ({ create }: { create: { key: string; value: unknown } }) => {
        assert.equal(create.key, "moderation.access.maker");
        return setting = { value: create.value, updatedAt: cutoff };
      },
    },
    $transaction: async (run: (tx: unknown) => Promise<unknown>) => run(db),
  };
  const base = { "@/lib/db": { prisma: db } };
  const access = isolated<typeof import("../lib/account-access")>("lib/account-access.ts", base);
  const actions = isolated<typeof import("../app/actions/adminUsers")>("app/actions/adminUsers.ts", {
    ...base, "@/lib/account-access": access,
    "@/lib/auth": {
      requireAdmin: async () => {
        if (!admin) throw Error("FORBIDDEN");
        return { id: "admin" };
      },
      isAdminUser: (user: typeof account) => user.role === "ADMIN" || user.email === "owner@example.test",
    },
  });
  const auth = (issued: Date | null) => isolated<typeof import("../lib/auth")>("lib/auth.ts", {
    ...base, "@/lib/account-access": access,
    react: { cache: (fn: unknown) => fn },
    "next/headers": { cookies: () => ({ get: () => ({ value: "test" }) }), headers: () => ({}) },
    "@/lib/better-auth": { auth: { api: {
      getSession: async () => issued ? { user: account, session: { createdAt: issued } } : null,
    } } },
  });
  return {
    account, revocations, access, auth, old, fresh, base,
    setAdmin: (value: boolean) => { admin = value; },
    change: actions.setUserBanAction,
  };
}

test("ban requires an admin and protects self, other admins, and the configured owner", async () => {
  const { change, account, setAdmin, revocations } = setup();
  const request = { userId: account.id, banned: true };
  setAdmin(false);
  await assert.rejects(change(request), /FORBIDDEN/);
  setAdmin(true);
  assert.ok("error" in await change({ ...request, userId: "admin" }));
  await assert.rejects(change({ ...request, reason: "x".repeat(501) }));
  account.role = "ADMIN";
  assert.ok("error" in await change(request));
  account.role = "MAKER";
  account.email = "owner@example.test";
  assert.ok("error" in await change(request));
  assert.deepEqual(revocations, []);
});

test("ban blocks Better Auth and first-party session lookup until a fresh login", async () => {
  const { change, access, auth, old, fresh, revocations } = setup();
  const request = { userId: "maker", banned: true, reason: "  Repeated spam  " };
  const primary = auth(old);
  assert.equal((await primary.requireUser()).id, "maker");
  const result = await change(request);
  assert.ok("ban" in result && result.ban?.reason === "Repeated spam");
  assert.deepEqual(revocations, ["maker"]);
  assert.equal(await access.isAccessBlocked("maker"), true);
  await assert.rejects(primary.requireUser(), /UNAUTHENTICATED/);
  await assert.rejects(auth(null).requireUser(), /UNAUTHENTICATED/);
  assert.ok("error" in await change(request));
  assert.deepEqual(await change({ userId: "maker", banned: false }), { ban: null });
  assert.equal(await access.isAccessBlocked("maker"), false);
  await assert.rejects(primary.requireUser(), /UNAUTHENTICATED/);
  assert.equal((await auth(fresh).requireUser()).id, "maker");
});

test("Better Auth refuses new sessions while an account is banned", async () => {
  const { change, access, account } = setup();
  const { auth } = isolated<{auth: {databaseHooks: {session: {create: {
    before: (data: {userId: string}) => Promise<void>;
  }}}}}>("lib/better-auth.ts", {
    "./account-access": access, "./db": { prisma: {} }, "./client-ip": clientIpModule,
    "better-auth": { betterAuth: (config: unknown) => config },
    "better-auth/api": { APIError: { from: (code: string) => Error(code) } },
    "better-auth/adapters/prisma": { prismaAdapter: () => ({}) },
    "better-auth/next-js": { nextCookies: () => ({}) },
    "better-auth/plugins": { emailOTP: () => ({}) },
    resend: { Resend: class {} },
  });
  const before = auth.databaseHooks.session.create.before;
  await change({ userId: account.id, banned: true });
  await assert.rejects(before({ userId: account.id }), /FORBIDDEN/);
  await change({ userId: account.id, banned: false });
  await before({ userId: account.id });
});

test("admins cannot verify an email, and changing one clears verification", async () => {
  const writes: Record<string, unknown>[] = [];
  const actions = isolated<typeof import("../app/actions/adminUsers")>("app/actions/adminUsers.ts", {
    "@/lib/auth": { requireAdmin: async () => ({ id: "admin" }) },
    "@/lib/account-access": {},
    "@/lib/queries/founders": { invalidateFoundersCache() {} },
    "@/lib/db": { prisma: { user: {
      findUniqueOrThrow: async () => ({ email: "Maker@example.test" }),
      findFirst: async () => null,
      update: async ({ data }: { data: Record<string, unknown> }) => { writes.push(data); },
      create: async ({ data }: { data: Record<string, unknown> }) => { writes.push(data); return data; },
    } } },
  });
  // A hand-made request can still send the old field.
  const forged = { emailVerified: true } as object;
  await actions.updateUserProfileAdminAction("maker", { ...forged, name: "Maker" });
  await actions.updateUserProfileAdminAction("maker", { ...forged, email: "maker@example.test" });
  await actions.updateUserProfileAdminAction("maker", { ...forged, email: "new@example.test" });
  await actions.createUserAdminAction({ ...forged, name: "New", username: "new", email: "new@example.test" });
  assert.deepEqual(writes.slice(0, 3), [
    { name: "Maker" }, {}, { email: "new@example.test", emailVerified: false },
  ]);
  assert.equal(writes[3].emailVerified, false);
});

test("comments and replies still save and increment counts without scheduling notifications", async () => {
  let count = 0;
  const saved: { parentId?: string }[] = [];
  let user: object | null = { id: "visitor", emailVerified: true, createdAt: new Date("2026-01-01") };
  let blocked: string | null = null;
  const db = {
    product: {
      findUnique: async () => ({ id: "product", status: "LIVE", ownerId: "maker", makers: [] }),
      update: async () => { count++; },
    },
    comment: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        ({ productId: where.id === "elsewhere" ? "other" : "product", parentId: null, isDeleted: false }),
      create: async ({ data }: { data: { parentId?: string } }) => { saved.push(data); return { id: "entry" }; },
    },
    $transaction: async (run: (tx: unknown) => Promise<unknown>) => run(db),
  };
  const { postComment } = isolated<typeof import("../app/actions/comments")>("app/actions/comments.ts", {
    "@/lib/auth": { getCurrentUser: async () => user },
    "@/lib/comment-limits": { commentBlockReason: async () => blocked, VERIFY_EMAIL_MESSAGE: "verify" },
    "@/lib/db": { prisma: db },
    "@/lib/jobs": { emit: () => assert.fail("No comment notifications") },
  });
  const post = (parentId?: string, body = "Hello") => postComment({ productSlug: "demo", body, parentId });
  assert.deepEqual(await post(), { id: "entry" });
  assert.deepEqual(await post("first"), { id: "entry" });
  assert.deepEqual(saved.map((c) => c.parentId), [undefined, "first"]);

  assert.ok("error" in await post("elsewhere"), "reply must belong to the same product");
  assert.ok("error" in await post(undefined, "   "), "blank comment");
  blocked = "slow down";
  assert.deepEqual(await post(), { error: "slow down" });
  blocked = null;
  user = { id: "visitor", emailVerified: false };
  assert.deepEqual(await post(), { error: "verify" });
  user = null;
  assert.ok("error" in await post());
  assert.equal(count, 2);
});

test("only the author can edit a comment, and the edit is dated", async () => {
  const row = {
    id: "entry", userId: "visitor", body: "Hello", isDeleted: false, isFlagged: false, productId: "product",
    editedAt: null as Date | null, product: { slug: "demo", status: "LIVE" },
  };
  let user: object | null = { id: "visitor", emailVerified: true };
  let blocked: string | null = null;
  const db = {
    comment: {
      findUnique: async ({ where }: { where: { id: string } }) => (where.id === row.id ? { ...row } : null),
      updateMany: async ({ where, data }: { where: Partial<typeof row>; data: Partial<typeof row> }) => {
        if (Object.entries(where).some(([key, value]) => row[key as keyof typeof row] !== value)) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      },
    },
    $transaction: async (run: (tx: unknown) => Promise<unknown>) => run(db),
  };
  const { editComment } = isolated<typeof import("../app/actions/comments")>("app/actions/comments.ts", {
    "@/lib/auth": { getCurrentUser: async () => user },
    "@/lib/comment-limits": { commentEditBlockReason: async () => blocked, VERIFY_EMAIL_MESSAGE: "verify" },
    "@/lib/db": { prisma: db },
  });
  const edit = (body: string, commentId = "entry") => editComment({ commentId, body });

  assert.deepEqual(await edit(" Hello "), {});
  assert.equal(row.editedAt, null, "saving the same text is not an edit");
  assert.deepEqual(await edit("Hello again"), {});
  assert.equal(row.body, "Hello again");
  assert.ok((row as { editedAt: unknown }).editedAt instanceof Date);

  const refused = async (reason: string, body = "Changed") => {
    assert.ok((await edit(body)).error, reason);
    assert.equal(row.body, "Hello again", reason);
  };
  await refused("blank", "   ");
  await refused("too long", "x".repeat(4001));
  assert.ok((await edit("Changed", "missing")).error);
  blocked = "slow down";
  assert.deepEqual(await edit("Changed"), { error: "slow down" });
  blocked = null;
  row.isFlagged = true;
  await refused("reported");
  row.isFlagged = false;
  row.isDeleted = true;
  await refused("deleted");
  row.isDeleted = false;
  row.product.status = "REJECTED";
  await refused("product not live");
  row.product.status = "LIVE";
  user = { id: "maker", emailVerified: true };
  await refused("someone else's comment");
  user = { id: "visitor", emailVerified: false };
  await refused("unverified");
  user = null;
  await refused("signed out");
});

test("old comment events and mail jobs drain silently, unrelated mail still dispatches", async () => {
  assert.ok(!TEMPLATES.some(t => String(t.id) === "comment-received"));
  let sent = 0;
  const { registry, sendAndLog } = isolated<typeof import("../lib/jobs/handlers")>("lib/jobs/handlers.ts", {
    resend: { Resend: class { emails = { send: async () => { sent++; return { data: {id: "ok"} }; } }; } },
    "@/lib/db": { prisma: {
      user: { findUnique: async () => ({ isSeed: false }) },
      emailLog: { create: async () => ({ id: "test" }), update: async () => {} },
    } },
    "@/app/admin/emailTemplates": { getTemplate: () => ({ subject: () => "", render: () => "", text: () => "" }) },
  });
  const mail = { templateId: "comment-received", to: "maker@example.test" };
  await registry["comment.posted"]!.run({ commentId: "old", productId: "demo" });
  await registry["email.send.requested"]!.run(mail);
  await sendAndLog({ ...mail, templateId: "welcome", trigger: "on-comment" });
  assert.equal(sent, 0);
  await registry["email.send.requested"]!.run({ ...mail, templateId: "welcome", trigger: "manual" });
  assert.equal(sent, 1);
});

test("existing first-party cookies resolve only unexpired app sessions and ignore retired cookies", async () => {
  const { readSessionCookie, appSessionTokens } = sessionCookies;
  for (const name of ["tlf.session_token", "__Secure-tlf.session_token", "better-auth.session_token", "__Secure-better-auth.session_token"]) {
    const value = readSessionCookie({ get: key => key === name ? { value: "s%3Aissued.signature" } : undefined });
    assert.ok(value);
    assert.ok(appSessionTokens(value).includes("issued"));
  }
  assert.deepEqual(appSessionTokens("%zz"), []);
  let cookie = "neon-auth.session_token";
  let calls = 0;
  const auth = isolated<typeof import("../lib/auth")>("lib/auth.ts", {
    react: { cache: (fn: unknown) => fn },
    "next/headers": {
      cookies: () => ({ get: (key: string) => key === cookie ? { value: "issued" } : undefined }),
      headers: () => ({}),
    },
    "@/lib/better-auth": { auth: { api: { getSession: async () => { calls++; return null; } } } },
    "@/lib/db": { prisma: { session: {
      findFirst: async ({where}: {where: {token: {in: string[]}; expiresAt: {gt: Date}}}) => {
        calls++;
        assert.deepEqual(Object.keys(where).sort(), ["expiresAt", "token"]);
        assert.deepEqual(where.token.in, ["issued"]);
        assert.ok(where.expiresAt.gt instanceof Date);
        return null;
      },
    } } },
  });
  assert.equal(await auth.resolveCurrentUser(), null);
  cookie = "__Secure-neon-auth.session_token";
  assert.equal(await auth.resolveCurrentUser(), null);
  assert.equal(calls, 0);
  cookie = "better-auth.session_token";
  assert.equal(await auth.resolveCurrentUser(), null);
  assert.equal(calls, 2);
});

test("a previously issued Better Auth cookie survives restart and sign-out leaves a second session valid", async () => {
  const { betterAuth } = await import("better-auth");
  const { memoryAdapter } = await import("better-auth/adapters/memory");
  const { NextResponse } = await import("next/server");
  const store = {
    user: [] as { id: string }[], session: [] as { token: string }[],
    account: [], verification: [],
  };
  const createAuth = () => betterAuth({
    baseURL: "https://example.test", secret: "temporary-secret-fixture-c65166ed-e103-4a60-b286",
    database: memoryAdapter(store), emailAndPassword: { enabled: true },
    advanced: { cookiePrefix: "tlf", useSecureCookies: true },
  });
  const before = createAuth();
  const credentials = { email: "maker@example.test", password: "Fixture-password-2468" };
  const signup = await before.api.signUpEmail({ body: { ...credentials, name: "Maker" }, asResponse: true });
  const login = await before.api.signInEmail({ body: credentials, asResponse: true });
  assert.equal(signup.status, 200);
  assert.equal(login.status, 200);
  assert.equal(store.session.length, 2);
  const first = signup.headers.get("set-cookie")!.split(";")[0];
  const second = login.headers.get("set-cookie")!.split(";")[0];
  assert.ok(first.startsWith("__Secure-tlf.session_token="));
  let cookie = first;
  const headers = () => new Headers({ cookie });
  const deps = {
    react: { cache: (fn: unknown) => fn },
    "next/server": { NextResponse },
    "next/headers": {
      headers, cookies: () => ({ get: (name: string) => cookie.startsWith(name + "=")
        ? { value: cookie.slice(name.length + 1) } : undefined }),
    },
    "@/lib/better-auth": { auth: createAuth() },
    "@/lib/account-access": { isAccessBlocked: async () => false },
    "@/lib/db": { prisma: {
      user: { findUnique: async ({ where }: { where: { id: string } }) => store.user.find(u => u.id === where.id) },
      session: {
        findFirst: async () => null,
        deleteMany: async ({ where }: { where: { token: { in: string[] } } }) => {
          const index = store.session.findIndex(s => where.token.in.includes(s.token));
          assert.ok(index >= 0);
          store.session.splice(index, 1);
        },
      },
    } },
  };
  const app = isolated<typeof import("../lib/auth")>("lib/auth.ts", deps);
  const logout = isolated<typeof import("../app/api/auth/sign-out/route")>("app/api/auth/sign-out/route.ts", deps);
  assert.equal((await app.requireUser()).id, store.user[0].id);
  assert.equal((await logout.GET()).status, 405);
  assert.equal(store.session.length, 2);
  const response = await logout.POST();
  assert.equal(response.status, 200);
  for (const name of sessionCookies.sessionCookieNames) assert.ok(response.headers.getSetCookie().some((c) => c.startsWith(`${name}=;`) && c.includes("Max-Age=0")));
  assert.equal(store.session.length, 1);
  assert.equal(await app.resolveCurrentUser(), null);
  cookie = second;
  assert.equal((await app.requireUser()).id, store.user[0].id);
});

test("a returning email-code user keeps their app ID without a password or linked social account", async () => {
  const { betterAuth } = await import("better-auth");
  const { memoryAdapter } = await import("better-auth/adapters/memory");
  const { emailOTP } = await import("better-auth/plugins");
  const email = "returning@example.test";
  const user = { id: "existing", name: "Returning", email, emailVerified: true, createdAt: new Date(), updatedAt: new Date() };
  const store = { user: [user], account: [], session: [], verification: [] };
  let code = "";
  const createAuth = () => betterAuth({
    baseURL: "https://example.test", secret: "temporary-secret-fixture-c65166ed-e103-4a60-b286",
    database: memoryAdapter(store), emailAndPassword: { enabled: true },
    advanced: { cookiePrefix: "tlf", useSecureCookies: true },
    plugins: [emailOTP({ otpLength: 6, expiresIn: 300, sendVerificationOTP: async ({ otp }) => { code = otp; } })],
  });
  const app = createAuth();
  await app.api.sendVerificationOTP({ body: { email, type: "sign-in" } });
  assert.ok(code);
  const login = await app.api.signInEmailOTP({ body: { email, otp: code }, asResponse: true });
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie")!.split(";")[0];
  const session = await createAuth().api.getSession({ headers: new Headers({ cookie }) });
  assert.equal(session?.user.id, user.id);
  assert.equal(store.user.length, 1);
  assert.equal(store.account.length, 0);
});
