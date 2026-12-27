export const PROFILE_TABS = ["products", "subscriptions", "saved", "settings"] as const;
export type ProfileTab = (typeof PROFILE_TABS)[number];

export const isProfileTab = (value: unknown): value is ProfileTab =>
  (PROFILE_TABS as readonly unknown[]).includes(value);
