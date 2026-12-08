// Pet care questionnaire for carers (promised in the Terms, section 8). Answered once per account.
// Imported Sharetribe carers already passed Fluffcy's verification there, so they don't need it.

export const EXPERIENCE = ["lt1", "1to3", "3to5", "5plus"] as const;
export const ANIMALS = ["dogs", "cats", "small", "birds", "reptiles"] as const;
export const MIN_ANSWER = 30;

export type QuestionnaireAnswers = {
  experience: (typeof EXPERIENCE)[number];
  animals: (typeof ANIMALS)[number][];
  ownPets: string;
  emergency: string;
  difficult: string;
  firstAid: string;
  agree: true;
};
