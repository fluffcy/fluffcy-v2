"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { onNewMessage } from "@/lib/realtime";
import { getUnreadTotal } from "@/app/actions/messages";

/** "Inbox" link with a live unread badge (updates when a message arrives or a conversation is read). */
export function InboxLink({ href, label, initial, className }: { href: string; label: string; initial: number; className: string }) {
  const [count, setCount] = useState(initial);
  const pathname = usePathname();

  // Re-check after navigating (e.g. opening a conversation marks it read).
  useEffect(() => {
    let alive = true;
    const t = setTimeout(() => getUnreadTotal().then((n) => alive && setCount(n)), 600);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [pathname]);

  // Live: any new message in one of my conversations (the database only sends me my own).
  useEffect(() => onNewMessage(() => setTimeout(() => getUnreadTotal().then(setCount), 400)), []);

  return (
    <Link href={href} className={`${className} relative inline-flex items-center gap-2`}>
      {label}
      {count > 0 && (
        <span aria-label={`${count} unread`} className="inline-flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-xs font-bold leading-5 text-white">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}
