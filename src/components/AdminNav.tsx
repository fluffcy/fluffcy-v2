import Link from "next/link";
import type { Dictionary } from "@/i18n/dictionaries";

export function AdminNav({ t, current }: { t: Dictionary["admin"]; current: "overview" | "listings" | "idDocs" | "users" | "funnel" | "bookings" | "settings" | "log" }) {
  const items = [
    { key: "overview", href: "/admin", label: t.nav.overview },
    { key: "listings", href: "/admin/listings", label: t.nav.listings },
    { key: "idDocs", href: "/admin/id-documents", label: t.nav.idDocs },
    { key: "users", href: "/admin/users", label: t.nav.users },
    { key: "funnel", href: "/admin/funnel", label: t.nav.funnel },
    { key: "bookings", href: "/admin/bookings", label: t.nav.bookings },
    { key: "settings", href: "/admin/settings", label: t.nav.settings },
    { key: "log", href: "/admin/log", label: t.nav.log },
  ] as const;
  return (
    <nav className="-mx-4 mb-8 overflow-x-auto px-4">
      <ul className="flex min-w-max gap-2">
        {items.map((i) => (
          <li key={i.key}>
            <Link
              href={i.href}
              className={`block rounded-full px-4 py-2 text-sm font-semibold ${
                current === i.key ? "bg-navy text-white" : "bg-white text-navy ring-1 ring-cream-200 hover:bg-cream"
              }`}
            >
              {i.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
