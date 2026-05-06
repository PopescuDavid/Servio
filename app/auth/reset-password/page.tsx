import { AuthCard } from "@/components/auth/AuthCard";

import { ResetPasswordForm } from "./ResetPasswordForm";

export const metadata = {
  title: "Choose a new password · Smart Restaurant Menu",
};

export default function ResetPasswordPage() {
  return (
    <AuthCard
      title="Choose a new password"
      subtitle="Pick something at least 8 characters long."
    >
      <ResetPasswordForm />
    </AuthCard>
  );
}
