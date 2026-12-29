"use client";

import { ClerkProvider, useAuth } from "@clerk/nextjs";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { ConvexReactClient } from "convex/react";
import { useMemo } from "react";

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
const clerkKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;

function ConvexBridge({ children }: { children: React.ReactNode }) {
  const client = useMemo(() => {
    if (!convexUrl) return null;
    return new ConvexReactClient(convexUrl);
  }, []);

  if (!client) {
    return (
      <div className="min-h-screen bg-[#faf9f6]">
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-sm text-amber-900">
          Setup required: copy <code>.env.example</code> to{" "}
          <code>.env.local</code> and configure Clerk + Convex environment
          variables.
        </div>
        {children}
      </div>
    );
  }

  return (
    <ConvexProviderWithClerk client={client} useAuth={useAuth}>
      {children}
    </ConvexProviderWithClerk>
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  if (!clerkKey) {
    return (
      <div className="min-h-screen bg-[#faf9f6]">
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-sm text-amber-900">
          Setup required: set <code>NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY</code> and{" "}
          <code>NEXT_PUBLIC_CONVEX_URL</code> in <code>.env.local</code> (see
          README).
        </div>
        {children}
      </div>
    );
  }

  return (
    <ClerkProvider
      afterSignOutUrl="/"
      appearance={{
        variables: {
          colorPrimary: "#065f46",
          borderRadius: "0.75rem",
        },
      }}
    >
      <ConvexBridge>{children}</ConvexBridge>
    </ClerkProvider>
  );
}
