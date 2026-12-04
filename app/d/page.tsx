// app/d/page.tsx
// WHAT IT'S FOR: Ben's page, at /d. His private link looks like /d#<key>. This page itself holds
// nothing and reads nothing on the server: the key after "#" never reaches the server, so the page
// hands it to DeliveryView, which runs in the browser and asks /api/delivery/open for that one
// delivery. A link that opens nothing shows the same plain message every time.
// Search engines are told not to list it, and the browser is told never to pass this address on to
// another site (Referrer-Policy: no-referrer, set in next.config.ts).
// WHO USES IT: Ben (made up), from the link the builder copies off the status page.
// WHY THE NAME: "d" for delivery; a short path keeps the link short. Folder path = URL (/d).

import type { Metadata } from "next";
import DeliveryView from "@/components/DeliveryView";

export const metadata: Metadata = {
  title: "Your weekly review",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function DeliveryPage() {
  return (
    <main className="!max-w-3xl">
      <DeliveryView />
    </main>
  );
}
