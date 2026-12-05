// The fixed list of service types (see PLAN.md decision 5).
// Names/descriptions live in the translation files under "services.<code>".
export const SERVICE_TYPES = [
  { code: "pet_sitting", audience: "carer", unit: "visit", icon: "🏠" },
  { code: "dog_walking", audience: "carer", unit: "walk", icon: "🦮" },
  { code: "grooming", audience: "carer", unit: "session", icon: "✂️" },
  { code: "boarding", audience: "carer", unit: "night", icon: "🛏️" },
  { code: "pet_taxi", audience: "carer", unit: "trip", icon: "🚗" },
  { code: "vet_services", audience: "vet", unit: "consultation", icon: "🩺" },
] as const;

export type ServiceCode = (typeof SERVICE_TYPES)[number]["code"];
