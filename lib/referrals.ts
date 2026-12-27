/**
 * Referral credits. A founder shares /r/<username>; when someone signs up
 * through it and their first launch goes live, the referrer gets one free
 * 3-day sidebar Spotlight. One Referral row is one credit.
 */
import { prisma } from "@/lib/db";
import { ensureGrowthTables } from "@/lib/jobs/schema";
import { bookRailSlotsFree } from "@/lib/rail-spotlight";
import { RAIL_REFERRAL_FREE } from "@/lib/rail-spotlight-shared";

export const REFERRAL_COOKIE = "tlf.ref";
export const REFERRAL_DAYS = 30;

/** Usernames as pickUniqueUsername and the profile form allow them. */
export const isReferralName = (name: string) => /^[A-Za-z0-9_.-]{1,64}$/.test(name);

export function referralFromCookie(header: string | null | undefined): string | null {
  const raw = header?.split(/;\s*/).find((c) => c.startsWith(`${REFERRAL_COOKIE}=`))?.slice(REFERRAL_COOKIE.length + 1);
  return raw && isReferralName(raw) ? raw : null;
}

/** Called once, when an account is created. */
export async function recordReferral(newUserId: string, cookieHeader: string | null | undefined) {
  const username = referralFromCookie(cookieHeader);
  if (!username) return;
  await ensureGrowthTables();
  const referrer = await prisma.user.findUnique({ where: { username }, select: { id: true, isSeed: true } });
  if (!referrer || referrer.isSeed || referrer.id === newUserId) return;
  await prisma.referral.createMany({ data: [{ referrerId: referrer.id, referredId: newUserId }], skipDuplicates: true });
}

/** Turns the launching founder's referral into a credit. Accounts that signed in
 *  from the referrer's own connection don't count. */
export async function qualifyReferral(launcherId: string): Promise<boolean> {
  await ensureGrowthTables();
  const referral = await prisma.referral.findUnique({ where: { referredId: launcherId } });
  if (!referral || referral.qualifiedAt) return false;

  const sessions = await prisma.session.findMany({
    where: { userId: { in: [referral.referrerId, launcherId] }, ipAddress: { not: null } },
    select: { userId: true, ipAddress: true },
  });
  const ipsOf = (id: string) => sessions.filter((s) => s.userId === id && s.ipAddress).map((s) => s.ipAddress);
  const referrerIps = new Set(ipsOf(referral.referrerId));
  if (ipsOf(launcherId).some((ip) => referrerIps.has(ip))) return false;

  const { count } = await prisma.referral.updateMany({
    where: { id: referral.id, qualifiedAt: null },
    data: { qualifiedAt: new Date() },
  });
  return count > 0;
}

export async function referralSummary(userId: string) {
  await ensureGrowthTables();
  const rows = await prisma.referral.findMany({
    where: { referrerId: userId },
    select: { qualifiedAt: true, redeemedAt: true },
  });
  const launched = rows.filter((r) => r.qualifiedAt).length;
  return {
    signedUp: rows.length,
    launched,
    credits: rows.filter((r) => r.qualifiedAt && !r.redeemedAt).length,
  };
}

/** Spends one credit on a 3-day Spotlight for one of the user's live products. */
export async function redeemReferralCredit(userId: string, productId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  await ensureGrowthTables();
  const product = await prisma.product.findFirst({
    where: { id: productId, ownerId: userId, status: "LIVE" },
    select: { id: true },
  });
  if (!product) return { ok: false, error: "Pick one of your live products." };

  const credit = await prisma.referral.findFirst({
    where: { referrerId: userId, qualifiedAt: { not: null }, redeemedAt: null },
    orderBy: { qualifiedAt: "asc" },
    select: { id: true },
  });
  // The conditional update is what stops two clicks spending the same credit.
  const claimed = credit
    ? await prisma.referral.updateMany({ where: { id: credit.id, redeemedAt: null }, data: { redeemedAt: new Date() } })
    : { count: 0 };
  if (!credit || claimed.count === 0) return { ok: false, error: "You don't have a credit to use." };

  try {
    const { purchaseId } = await bookRailSlotsFree({
      userId,
      items: [{ type: "product", productId: product.id }],
      blocks: 1,
      free: RAIL_REFERRAL_FREE,
    });
    await prisma.referral.update({ where: { id: credit.id }, data: { purchaseId } });
    return { ok: true };
  } catch (err) {
    console.error("[referrals] booking failed, credit returned:", err);
    await prisma.referral.update({ where: { id: credit.id }, data: { redeemedAt: null } });
    return { ok: false, error: "The Spotlight couldn't be booked. Your credit is still there, so please try again." };
  }
}
