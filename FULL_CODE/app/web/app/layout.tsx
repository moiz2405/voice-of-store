import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Voice-of-Store — Saffron Retail",
  description:
    "Weekly regional briefs, routing and emerging-issue flags built from multi-channel store feedback.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
