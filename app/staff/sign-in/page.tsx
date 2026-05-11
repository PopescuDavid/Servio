import Link from "next/link";

import { StaffSignInForm } from "./StaffSignInForm";

export const metadata = {
  title: "Autentificare staff · Smart Restaurant",
};

export default function StaffSignInPage({
  searchParams,
}: {
  searchParams: { next?: string };
}) {
  return (
    <div className="min-h-screen bg-[#0f0f12] text-white flex flex-col">
      <header className="h-nav flex items-center px-6">
        <Link
          href="/"
          className="font-display font-semibold text-[17px] text-white/80 hover:text-white"
        >
          ◆ Smart Restaurant
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 pb-12">
        <div className="w-full max-w-[400px]">
          <div className="mb-8">
            <p className="text-fine uppercase tracking-wider text-white/40">
              Aplicația chelnerului
            </p>
            <h1 className="text-display-md font-display font-semibold mt-1">
              Bun venit înapoi
            </h1>
            <p className="text-body text-white/60 mt-2">
              Autentifică-te ca să primești comenzile mesei tale.
            </p>
          </div>

          <StaffSignInForm next={searchParams.next} />

          <div className="mt-8 pt-6 border-t border-white/10 flex flex-col gap-3 text-caption">
            <Link
              href="/auth/forgot-password"
              className="text-action-on-dark hover:underline"
            >
              Am uitat parola
            </Link>
            <span className="text-white/50">
              Ești proprietar de restaurant?{" "}
              <Link
                href="/sign-in"
                className="text-action-on-dark hover:underline"
              >
                Intră în panoul de management →
              </Link>
            </span>
          </div>
        </div>
      </main>

      <footer className="py-6 px-6 text-fine text-white/30 text-center">
        © {new Date().getFullYear()} Smart Restaurant
      </footer>
    </div>
  );
}
