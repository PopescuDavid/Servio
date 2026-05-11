import Link from "next/link";

import { AuthCard, FormError } from "@/components/auth/AuthCard";

import { SignInForm } from "./SignInForm";

export const metadata = {
  title: "Sign in · Smart Restaurant Menu",
};

const ERROR_COPY: Record<string, string> = {
  missing_code: "That confirmation link was invalid. Please sign in.",
  expired_link:
    "That confirmation link expired. Sign in or request a new email.",
};

export default function SignInPage({
  searchParams,
}: {
  searchParams: { next?: string; error?: string };
}) {
  const banner = searchParams.error ? ERROR_COPY[searchParams.error] : null;

  return (
    <AuthCard
      title="Sign in"
      subtitle="Manage your restaurant — menu, orders, analytics."
      footer={
        <div className="flex flex-col gap-3">
          <div className="flex justify-between">
            <Link href="/auth/forgot-password" className="text-action">
              Forgot password?
            </Link>
            <span>
              New here?{" "}
              <Link href="/sign-up" className="text-action">
                Create an account
              </Link>
            </span>
          </div>
          <div className="pt-3 border-t border-divider text-fine">
            Are you a waiter / kitchen staff?{" "}
            <Link href="/staff/sign-in" className="text-action">
              Staff sign in →
            </Link>
          </div>
        </div>
      }
    >
      {banner ? <FormError>{banner}</FormError> : null}
      <SignInForm next={searchParams.next} />
    </AuthCard>
  );
}
