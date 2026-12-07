"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { submitReview, type ReviewFormState } from "@/app/actions/reviews";
import { Alert, SubmitButton, inputClass } from "@/components/ui";

export type ReviewLabels = {
  rating: string;
  stars: string[];
  body: string;
  bodyPlaceholder: string;
  submit: string;
  thanks: string;
  errors: Record<string, string>;
};

export function ReviewForm({ bookingId, labels }: { bookingId: string; labels: ReviewLabels }) {
  const [state, action] = useActionState<ReviewFormState, FormData>(submitReview, {});
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [body, setBody] = useState("");
  const router = useRouter();
  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state.ok, router]);
  if (state.ok) return <Alert kind="success">{labels.thanks}</Alert>;
  const shown = hover || rating;

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="booking_id" value={bookingId} />
      <input type="hidden" name="rating" value={rating || ""} />
      <fieldset>
        <legend className="mb-1 text-sm font-semibold text-navy">{labels.rating}</legend>
        <div className="flex items-center gap-1" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`${n} – ${labels.stars[n - 1]}`}
              aria-pressed={rating === n}
              onClick={() => setRating(n)}
              onMouseEnter={() => setHover(n)}
              className={`text-4xl leading-none transition ${n <= shown ? "text-amber-500" : "text-cream-200"} hover:scale-110`}
            >
              ★
            </button>
          ))}
          {shown > 0 && <span className="ml-2 text-sm font-semibold text-navy">{labels.stars[shown - 1]}</span>}
        </div>
      </fieldset>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-navy">{labels.body}</span>
        <textarea name="body" rows={4} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} placeholder={labels.bodyPlaceholder} className={inputClass} />
      </label>
      {state.error && <Alert kind="error">{labels.errors[state.error]}</Alert>}
      <SubmitButton className={rating ? "" : "pointer-events-none opacity-50"}>{labels.submit}</SubmitButton>
    </form>
  );
}
