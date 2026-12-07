import type { ReactNode } from "react";
import { Card } from "./ui";

/** Centered card used by sign-up, login and password pages. */
export function AuthShell({ title, subtitle, children, wide }: { title: string; subtitle?: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={`mx-auto px-4 py-12 ${wide ? "max-w-2xl" : "max-w-md"}`}>
      <h1 className="text-center text-3xl font-extrabold text-navy">{title}</h1>
      {subtitle && <p className="mt-2 text-center text-muted">{subtitle}</p>}
      <Card className="mt-8">{children}</Card>
    </div>
  );
}
