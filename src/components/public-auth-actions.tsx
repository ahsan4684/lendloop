"use client";

import Link from "next/link";
import { SignInButton, SignedIn, SignedOut, UserButton } from "@clerk/nextjs";
import { ArrowRight } from "lucide-react";

const hasClerk = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

export function PublicHeaderActions() {
  if (!hasClerk) {
    return (
      <Link
        href="/sign-in"
        className="inline-flex items-center gap-2 rounded-full bg-emerald-800 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-emerald-900"
      >
        Sign in to lend or borrow
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <SignedOut>
        <SignInButton mode="modal" forceRedirectUrl="/board">
          <button
            type="button"
            className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-emerald-800 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-emerald-900"
          >
            Sign in to lend or borrow
          </button>
        </SignInButton>
      </SignedOut>
      <SignedIn>
        <Link
          href="/board"
          className="inline-flex items-center gap-1.5 rounded-full bg-emerald-800 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-emerald-900"
        >
          Open board
          <ArrowRight className="h-4 w-4" />
        </Link>
        <UserButton afterSignOutUrl="/" />
      </SignedIn>
    </div>
  );
}

export function PublicHeroCta() {
  if (!hasClerk) {
    return (
      <Link
        href="/sign-in"
        className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-5 py-3 text-sm font-medium text-white shadow-sm transition-colors hover:bg-emerald-900"
      >
        Sign in to lend or borrow
        <ArrowRight className="h-4 w-4" />
      </Link>
    );
  }

  return (
    <>
      <SignedOut>
        <SignInButton mode="modal" forceRedirectUrl="/board">
          <button
            type="button"
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-800 px-5 py-3 text-sm font-medium text-white shadow-sm transition-colors hover:bg-emerald-900"
          >
            Sign in to lend or borrow
            <ArrowRight className="h-4 w-4" />
          </button>
        </SignInButton>
      </SignedOut>
      <SignedIn>
        <Link
          href="/board"
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-5 py-3 text-sm font-medium text-white shadow-sm transition-colors hover:bg-emerald-900"
        >
          Go to neighborhood board
          <ArrowRight className="h-4 w-4" />
        </Link>
      </SignedIn>
    </>
  );
}
