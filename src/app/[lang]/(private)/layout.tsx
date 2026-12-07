// Pages in this folder depend on who is logged in (cookies) or on the URL query,
// so they are rendered fresh on every request instead of being prerendered.
export const instant = false;

export default function PrivateLayout({ children }: { children: React.ReactNode }) {
  return children;
}
