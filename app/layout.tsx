import type { Metadata } from "next";
import "./globals.css";

const SITE_URL = "https://demovault-cyan.vercel.app";
const TITLE = "DemoVault — Protect Your Website Demos From Theft";
const DESCRIPTION =
  "Send clients a watermarked, expiring, password-protected link to your HTML demo instead of the source files.";

export const metadata: Metadata = {
  // Required for the social card: og:image must be an absolute URL, and with
  // no base Next emits a relative one that no scraper will follow.
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: SITE_URL,
    siteName: "DemoVault",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-900 text-slate-100">
        {children}
      </body>
    </html>
  );
}
