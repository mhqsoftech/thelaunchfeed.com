/** What each newsletter outcome says, on the page and in the form. */
export const NEWSLETTER_MESSAGES = {
  sent: "Check your inbox and confirm to start getting it.",
  invalid: "That email address doesn't look right.",
  disposable: "Please use your regular email address.",
  busy: "Too many sign-ups right now. Please try again in an hour.",
  failed: "That didn't go through. Please try again.",
  confirmed: "You're in. The next issue arrives on Monday.",
  left: "You're unsubscribed. We won't email you the newsletter again.",
  expired: "This link is no longer valid. Sign up again to get a new one.",
} as const;

export type NewsletterStatus = keyof typeof NEWSLETTER_MESSAGES;
export const isNewsletterStatus = (s: string): s is NewsletterStatus => Object.hasOwn(NEWSLETTER_MESSAGES, s);
