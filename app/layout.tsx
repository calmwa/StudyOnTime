import type { Metadata } from "next";
import "./globals.css";
import { ClerkProvider } from "@clerk/nextjs";

export const metadata: Metadata = {
  title: "Study On Time | Academic Copilot & Grade Tracker",
  description: "Plan study sessions, track course grades and deadlines, and learn from your own Canvas course material with Study On Time.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const clerkEnabled = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
  const content = clerkEnabled ? <ClerkProvider>{children}</ClerkProvider> : children;
  return (
    <html lang="en" className="dark">
      <body className="bg-background text-gray-100 min-h-screen antialiased selection:bg-emerald-500/30 selection:text-emerald-300">{content}</body>
    </html>
  );
}
