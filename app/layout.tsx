// app/layout.tsx
// WHAT IT'S FOR: the frame around every page: the <html> and <body> tags and the shared styles.
// It holds NO header on purpose: Ben's private page (/d) sits under this layout too, and Ben has no
// account, so it must not show the builder's "Sign in" link. The header bar (components/SiteHeader.tsx)
// is added by the pages that are mine: the two status pages, the login layout, the home page and
// the 401 page. A guard test fails if the header ever comes back here or onto Ben's page.
// WHO USES IT: Next.js wraps every page in it automatically.
// WHY THE NAME: "layout.tsx" is the Next.js name for a shared layout; ".tsx" = screen code.

import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Weekly Digest",
  description: "A weekly review of a barbershop's appointments, for the owner.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
      </body>
    </html>
  );
}
