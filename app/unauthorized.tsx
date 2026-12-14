// app/unauthorized.tsx
// WHAT IT'S FOR: what a browser sees when it asks for a page behind the status sign-in without
// being signed in: the status code 401 and ONE plain line. It names nothing: no page title, no
// record, no count, no hint of what's behind the door.
// WHO USES IT: Next.js shows it whenever a page calls unauthorized() (app/admin/status and
// app/admin/logs do, before reading anything).
// WHY THE NAME: Next.js looks for a file called "unauthorized" in app/ for the 401 screen;
// ".tsx" = screen code.

import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";

export default function Unauthorized() {
  return (
    <>
      <SiteHeader />
      <main className="!max-w-sm">
        <p>Sign in to see this page.</p>
        <p>
          <Link href="/login">Sign in</Link>
        </p>
      </main>
    </>
  );
}
