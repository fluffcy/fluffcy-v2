// Contact form options (shared by the form and the server action).
export const SUPPORT_EMAIL = "support@fluffcy.com";
export const CONTACT_TOPICS = ["question", "booking", "carer", "problem"] as const;
export type ContactTopic = (typeof CONTACT_TOPICS)[number];
export const isContactTopic = (v: unknown): v is ContactTopic => (CONTACT_TOPICS as readonly unknown[]).includes(v);
