import { DashboardTopBar } from "@/components/dashboard/DashboardTopBar";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-parchment">
      <DashboardTopBar />
      <main className="px-10 py-12 max-w-grid mx-auto">{children}</main>
    </div>
  );
}
