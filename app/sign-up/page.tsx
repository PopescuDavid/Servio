import Link from "next/link";

import { AuthCard } from "@/components/auth/AuthCard";

import { SignUpForm } from "./SignUpForm";

export const metadata = {
  title: "Create account · Smart Restaurant Menu",
};

export default function SignUpPage() {
  return (
    <AuthCard
      title="Create your account"
      subtitle="Use the email your owner expects to invite. You'll get a confirmation link."
      footer={
        <span>
          Already have an account?{" "}
          <Link href="/sign-in" className="text-action">
            Sign in
          </Link>
        </span>
      }
    >
      <SignUpForm />
    </AuthCard>
  );
}
