import Link from "next/link";

import { AuthCard } from "@/components/auth/AuthCard";

import { ForgotPasswordForm } from "./ForgotPasswordForm";

export const metadata = {
  title: "Reset password · Smart Restaurant Menu",
};

export default function ForgotPasswordPage() {
  return (
    <AuthCard
      title="Reset your password"
      subtitle="We'll email you a link to choose a new password."
      footer={
        <span>
          Remembered it?{" "}
          <Link href="/sign-in" className="text-action">
            Sign in
          </Link>
        </span>
      }
    >
      <ForgotPasswordForm />
    </AuthCard>
  );
}
