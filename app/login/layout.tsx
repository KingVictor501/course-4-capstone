// app/login/layout.tsx
// WHAT IT'S FOR: puts the site's header bar (components/SiteHeader.tsx) above every page under
// /login. The header lives here, and not in the root layout, so Ben's private page (/d) never shows
// the builder's "Sign in" link: he has no account.
// WHO USES IT: Next.js wraps every page under app/login in it automatically.
// WHY THE NAME: "layout.tsx" is the Next.js name for a shared layout; ".tsx" = screen code.

import SiteHeader from "@/components/SiteHeader";

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      {children}
    </>
  );
}
