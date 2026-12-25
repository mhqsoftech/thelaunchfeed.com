import type { Prisma, User } from "@prisma/client";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** Short replies like "Thank you!" are often repeated honestly. */
const DUPLICATE_MIN_LENGTH = 40;

export const COMMENT_LIMITS = {
  gapMs: 15_000,
  burst: { windowMs: 10 * MINUTE, max: 5, founderMax: 20 },
  daily: { max: 20, founderMax: 60, newAccountMax: 5 },
};

export const VERIFY_EMAIL_MESSAGE =
  "Verify your email first: sign out, then sign in with an emailed code.";

const normalize = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/**
 * Returns why this comment can't be posted, or null. Run it inside the same
 * transaction as the insert: the lock makes parallel requests from one account
 * wait for each other, so a script can't slip past the counts.
 */
export async function commentBlockReason(
  tx: Prisma.TransactionClient,
  user: Pick<User, "id" | "createdAt">,
  input: { body: string; productId: string; isFounder: boolean },
  now = new Date(),
): Promise<string | null> {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${"comment:" + user.id}))::text`;

  const ago = (ms: number) => new Date(now.getTime() - ms);
  // Deleted comments still count, so removing spam doesn't reset the limits.
  const recent = await tx.comment.findMany({
    where: { userId: user.id, createdAt: { gte: ago(DAY) } },
    orderBy: { createdAt: "desc" },
    take: COMMENT_LIMITS.daily.founderMax,
    select: { body: true, createdAt: true, productId: true },
  });

  if (recent[0] && recent[0].createdAt > ago(COMMENT_LIMITS.gapMs)) {
    return "You're commenting too fast. Wait a few seconds and try again.";
  }

  const { burst, daily } = COMMENT_LIMITS;
  const inBurst = recent.filter((c) => c.createdAt > ago(burst.windowMs)).length;
  if (inBurst >= (input.isFounder ? burst.founderMax : burst.max)) {
    return "You've posted several comments in a row. Try again in a few minutes.";
  }

  const isNew = user.createdAt > ago(DAY);
  const dailyMax = input.isFounder ? daily.founderMax : isNew ? daily.newAccountMax : daily.max;
  if (recent.length >= dailyMax) return "You've reached today's comment limit. Try again tomorrow.";

  const text = normalize(input.body);
  if (text.length >= DUPLICATE_MIN_LENGTH) {
    const posted = await tx.comment.findMany({
      where: { createdAt: { gte: ago(7 * DAY) }, OR: [{ userId: user.id }, { productId: input.productId }] },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: { body: true },
    });
    if (posted.some((c) => normalize(c.body) === text)) return "This comment has already been posted.";
  }
  return null;
}
