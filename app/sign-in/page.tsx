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
      subtitle="Use your staff credentials to manage the restaurant."
      footer={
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
      }
    >
      {banner ? <FormError>{banner}</FormError> : null}
      <SignInForm next={searchParams.next} />
    </AuthCard>
  );
}
