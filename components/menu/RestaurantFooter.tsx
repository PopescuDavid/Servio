// Minimal footer for the diner menu. Contact + allergen note + ©.
// No placeholder link columns — the diner doesn't need them.

type Props = {
  restaurantName: string;
  supportEmail?: string | null;
  supportPhone?: string | null;
  address?: string | null;
  city?: string | null;
};

export function RestaurantFooter({
  restaurantName,
  supportEmail,
  supportPhone,
  address,
  city,
}: Props) {
  return (
    <footer className="bg-parchment px-4 sm:px-6 py-8 mt-8 text-caption text-ink-muted">
      <div className="max-w-text mx-auto flex flex-col gap-2">
        <div className="text-ink font-semibold">{restaurantName}</div>
        {address || city ? (
          <div>{[address, city].filter(Boolean).join(", ")}</div>
        ) : null}
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {supportEmail ? (
            <a className="hover:text-ink" href={`mailto:${supportEmail}`}>
              {supportEmail}
            </a>
          ) : null}
          {supportPhone ? (
            <a
              className="hover:text-ink"
              href={`tel:${supportPhone.replace(/\s+/g, "")}`}
            >
              {supportPhone}
            </a>
          ) : null}
        </div>
        <div className="text-fine text-ink-muted/70 mt-2">
          © {new Date().getFullYear()} {restaurantName}
        </div>
      </div>
    </footer>
  );
}
