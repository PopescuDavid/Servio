import Link from "next/link";

export function AuthCard({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-parchment flex flex-col">
      <header className="h-nav flex items-center px-6">
        <Link
          href="/"
          className="font-display font-semibold text-[17px] text-ink"
        >
          ◆ Smart Restaurant Menu
        </Link>
      </header>
      <main className="flex-1 flex items-start justify-center px-6 py-12">
        <div className="w-full max-w-[420px] bg-canvas border border-hairline rounded-lg shadow-product p-10">
          <h2 className="text-display-md mb-2">{title}</h2>
          {subtitle ? (
            <p className="text-ink-muted text-body mb-8">{subtitle}</p>
          ) : (
            <div className="mb-8" />
          )}
          {children}
          {footer ? (
            <div className="mt-8 pt-6 border-t border-divider text-caption text-ink-muted">
              {footer}
            </div>
          ) : null}
        </div>
      </main>
    </div>
  );
}

export function FormField({
  label,
  name,
  type,
  autoComplete,
  required = true,
  defaultValue,
  minLength,
}: {
  label: string;
  name: string;
  type: "email" | "password" | "text";
  autoComplete?: string;
  required?: boolean;
  defaultValue?: string;
  minLength?: number;
}) {
  return (
    <label className="flex flex-col gap-2 mb-5">
      <span className="text-caption text-ink-80 font-semibold">{label}</span>
      <input
        name={name}
        type={type}
        autoComplete={autoComplete}
        required={required}
        defaultValue={defaultValue}
        minLength={minLength}
        className="
          h-11 px-3 rounded-sm border border-hairline bg-canvas text-body
          focus:border-action focus:outline-none focus:ring-2 focus:ring-action/30
        "
      />
    </label>
  );
}

export function FormError({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p
      role="alert"
      className="text-caption text-[#b3261e] bg-[#fef0ee] border border-[#f5c4bf] rounded-sm px-3 py-2 mb-4"
    >
      {children}
    </p>
  );
}

export function FormSuccess({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p
      role="status"
      className="text-caption text-[#0a6b3b] bg-[#e9f6ee] border border-[#bfe2cb] rounded-sm px-3 py-2 mb-4"
    >
      {children}
    </p>
  );
}
