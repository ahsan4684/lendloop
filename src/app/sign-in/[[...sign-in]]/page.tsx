import { SignIn } from "@clerk/nextjs";
import { BrandMark } from "@/components/brand-mark";

export default function SignInPage() {
  const hasClerk = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#faf9f6] px-4 py-12">
      <div className="mb-8">
        <BrandMark href="/" />
      </div>
      {hasClerk ? (
        <SignIn
          fallbackRedirectUrl="/board"
          signUpUrl="/sign-up"
          appearance={{
            elements: {
              card: "shadow-sm border border-stone-200/80 rounded-2xl",
            },
          }}
        />
      ) : (
        <div className="max-w-md rounded-2xl border border-stone-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-base font-semibold text-stone-900">
            Clerk not configured yet
          </h1>
          <p className="mt-2 text-sm text-stone-600">
            Add <code>NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY</code> and{" "}
            <code>CLERK_SECRET_KEY</code> to <code>.env.local</code> to enable
            authentication.
          </p>
        </div>
      )}
    </div>
  );
}
