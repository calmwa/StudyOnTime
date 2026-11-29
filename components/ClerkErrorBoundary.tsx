"use client";

import React, { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string | null;
}

/**
 * Catches Clerk SDK rendering / network errors and shows a visible
 * error state instead of a blank form.  Common causes:
 * - The publishable key encodes a stale Clerk frontend-API domain
 *   (e.g. clerk.canvascopilot.com instead of clerk.studyontime.com).
 * - DNS for the Clerk subdomain has not propagated yet.
 * - Network failure reaching Clerk's servers.
 */
export class ClerkErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[ClerkErrorBoundary] Clerk failed to render:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto max-w-md rounded-xl border border-red-500/30 bg-red-500/10 p-6 text-center">
          <h2 className="text-lg font-semibold text-red-300">
            Authentication unavailable
          </h2>
          <p className="mt-2 text-sm text-gray-300">
            The sign-in service could not load. This usually means the Clerk
            domain configuration is out of sync with this deployment.
          </p>
          {this.state.errorMessage && (
            <pre className="mt-3 overflow-x-auto rounded-lg bg-black/40 p-3 text-left text-xs text-gray-400">
              {this.state.errorMessage}
            </pre>
          )}
          <p className="mt-4 text-xs text-gray-500">
            If you are the site owner, verify that{" "}
            <code className="text-gray-400">
              NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
            </code>{" "}
            matches the production Clerk instance for this domain, and that the
            Clerk DNS records have been verified.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 rounded-lg bg-red-600/80 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-500"
          >
            Retry
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
