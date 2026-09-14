import { SignIn } from "@clerk/nextjs";
import Link from "next/link";
import { ClerkErrorBoundary } from "@/components/ClerkErrorBoundary";

export default function AuthPage() {
  const clerkConfigured = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-6 bg-background px-4 py-10">
      <Link href="/welcome" className="text-sm font-semibold text-emerald-300">
        ← Study On Time
      </Link>
      <h1 className="text-2xl font-bold">Welcome back</h1>
      {clerkConfigured ? (
        <ClerkErrorBoundary>
          <SignIn
            routing="path"
            path="/sign-in"
            signUpUrl="/sign-up"
            fallbackRedirectUrl="/"
            signUpFallbackRedirectUrl="/"
          />
        </ClerkErrorBoundary>
      ) : (
        <p className="text-sm text-gray-400">
          Account sign-in is not configured in this local environment.
        </p>
      )}
    </main>
  );
}
