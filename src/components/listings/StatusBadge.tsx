import type { ListingStatus } from "@/lib/listings";

const styles: Record<ListingStatus, string> = {
  draft: "bg-cream-200 text-navy",
  pending_review: "bg-amber-100 text-amber-900",
  published: "bg-mint-100 text-navy ring-1 ring-mint",
  rejected: "bg-red-50 text-red-800",
  closed: "bg-gray-100 text-gray-700",
};

export function StatusBadge({ status, label }: { status: ListingStatus; label: string }) {
  return <span className={`inline-block rounded-full px-3 py-1 text-xs font-bold ${styles[status]}`}>{label}</span>;
}
