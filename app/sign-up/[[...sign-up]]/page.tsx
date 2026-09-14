import { SignUp } from "@clerk/nextjs";
import Link from "next/link";
import { ClerkErrorBoundary } from "@/components/ClerkErrorBoundary";

export default function AuthPage() {
  const clerkConfigured = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-6 bg-background px-4 py-10">
      <Link href="/welcome" className="text-sm font-semibold text-emerald-300">
        ← Study On Time
      </Link>
      <h1 className="text-2xl font-bold">Create your account</h1>
      {clerkConfigured ? (
        <ClerkErrorBoundary>
          <SignUp
            routing="path"
            path="/sign-up"
            signInUrl="/sign-in"
            fallbackRedirectUrl="/"
            signInFallbackRedirectUrl="/"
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
