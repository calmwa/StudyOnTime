import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "UNCC AI Academic Copilot",
  description: "Executive Command Center & Grade Tracker for UNCC Graduate Studies",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="bg-background text-gray-100 min-h-screen antialiased selection:bg-emerald-500/30 selection:text-emerald-300">
        {children}
      </body>
    </html>
  );
}
