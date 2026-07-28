import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DemoVault — Protect Your Website Demos From Theft",
  description:
    "Send clients a watermarked, expiring, password-protected link to your HTML demo instead of the source files.",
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
