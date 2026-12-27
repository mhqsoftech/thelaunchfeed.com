/**
 * Words that mean a person must look at a submission before it goes live.
 * A match never rejects anything: the scheduler leaves the submission in the
 * queue until an admin publishes or rejects it (lib/publish.ts).
 */
export const REVIEW_RULES: Array<{ label: string; pattern: RegExp }> = [
  {
    label: "Market manipulation",
    pattern:
      /\b(volume|bump|wash[\s-]?trad\w*|market[\s-]?mak\w*)[\s-]*(&|and|\/|\+)?[\s-]*(volume|bump)?[\s-]*bots?\b|\bwash[\s-]?trad(e|es|ing)\b|\b(boost|fake|inflate)\w*\b[^.\n]{0,40}\b(trading volume|token volume|coin'?s visibility)\b|\bpump[\s-]?(and|&|n)[\s-]?dump\b/i,
  },
  {
    label: "Fake engagement",
    pattern:
      /\b(buy|cheap|instant|fake|bulk)\b[^.\n]{0,25}\b(followers|likes|upvotes|reviews|views|subscribers)\b|\b(upvote|follower|review|like|view)[\s-]?(bot|farm)s?\b/i,
  },
  {
    label: "Account abuse",
    pattern: /\b(account|captcha)[\s-]?(cracker|stealer|farm)s?\b|\b(aged|bulk|hacked|stolen)\b[^.\n]{0,20}\baccounts\b|\bcredential stuffing\b/i,
  },
];

export function reviewFlags(sub: { name: string; tagline: string; description?: string | null; tags?: string[] }): string[] {
  const text = [sub.name, sub.tagline, sub.description ?? "", (sub.tags ?? []).join(", ")].join("\n");
  return REVIEW_RULES.filter((r) => r.pattern.test(text)).map((r) => r.label);
}
