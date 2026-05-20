"use client";

// The interactive part of the dashboard top bar.
//
// Two layouts in one component:
//   * ≥ md  — horizontal nav, active pill highlight, restaurant
//             switcher inline, user avatar with dropdown menu.
//   * < md  — compact header with a hamburger; tapping it slides in a
//             full-height drawer with the same nav items, restaurant
//             switcher, and sign-out CTA.
//
// Active link detection is `usePathname()` based. Every page in /dashboard
// owns its own segment, so a simple "starts with" check (with the
// exception of /dashboard itself, matched exactly) is reliable.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  ChefHat,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  type LucideIcon,
  Martini,
  Menu,
  Settings,
  Users,
  X,
} from "lucide-react";

import { signOut, switchRestaurant } from "@/lib/auth/actions";
import type { Membership } from "@/lib/auth/current";

export type NavIconKey =
  | "dashboard"
  | "floor"
  | "kitchen"
  | "bar"
  | "menu"
  | "settings";

export type NavItem = {
  href: string;
  label: string;
  icon: NavIconKey;
};

// Translated chrome strings. Resolved server-side in DashboardTopBar
// from the `staff_locale` cookie so this client component stays locale-
// agnostic and we don't pull the translator into the bundle.
export type NavLabels = {
  signedInAs: string;
  signOut: string;
  restaurant: string;
  role: string;
  activeRestaurant: string;
  accountMenu: string;
  openMenu: string;
  closeMenu: string;
  mainNav: string;
  roleOwner: string;
  roleManager: string;
  roleWaiter: string;
  roleKitchen: string;
  roleBar: string;
};

type Props = {
  user: { email: string } | null;
  memberships: Membership[];
  active: Membership | null;
  navItems: NavItem[];
  labels: NavLabels;
  // RO baselines used on station boards (/dashboard/bar, /dashboard/
  // kitchen) which don't expose the RO/EN toggle. A waiter who flipped
  // EN on /floor shouldn't drag the chrome language onto stations
  // staffed by RO-only kitchen / bar crews.
  navItemsRo: NavItem[];
  labelsRo: NavLabels;
};

// Pages where the navbar stays RO regardless of staff_locale.
const RO_PINNED_PREFIXES = ["/dashboard/bar", "/dashboard/kitchen"];

function isRoPinnedPath(pathname: string): boolean {
  return RO_PINNED_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(p + "/")
  );
}

const NAV_ICONS: Record<NavIconKey, LucideIcon> = {
  dashboard: LayoutDashboard,
  floor: Users,
  kitchen: ChefHat,
  bar: Martini,
  menu: BookOpen,
  settings: Settings,
};

function isActiveLink(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href || pathname.startsWith(href + "/");
}

export function DashboardNav({
  user,
  memberships,
  active,
  navItems: navItemsT,
  labels: labelsT,
  navItemsRo,
  labelsRo,
}: Props) {
  const pathname = usePathname();
  const pinRo = isRoPinnedPath(pathname);
  const labels = pinRo ? labelsRo : labelsT;
  const navItems = pinRo ? navItemsRo : navItemsT;
  const roleLabelMap: Record<string, string> = {
    owner: labels.roleOwner,
    manager: labels.roleManager,
    waiter: labels.roleWaiter,
    kitchen: labels.roleKitchen,
    bar: labels.roleBar,
  };
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  // User menu: close on outside click.
  useEffect(() => {
    if (!userMenuOpen) return;
    const handler = (e: MouseEvent) => {
      if (!userMenuRef.current?.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [userMenuOpen]);

  // Both menus: close on ESC.
  useEffect(() => {
    if (!mobileOpen && !userMenuOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileOpen(false);
        setUserMenuOpen(false);
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [mobileOpen, userMenuOpen]);

  // Auto-close mobile drawer on route change (link tap navigates).
  useEffect(() => {
    setMobileOpen(false);
    setUserMenuOpen(false);
  }, [pathname]);

  // Lock body scroll while the mobile drawer is open.
  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileOpen]);

  const userInitial = (user?.email?.[0] ?? "?").toUpperCase();
  const restaurantName = active?.restaurant.name ?? "Smart Restaurant";
  // Always a single letter — `brand_mark` from the DB can be free-form
  // text (sometimes the same as the name) and we'd rather not stuff a
  // word into a 36px badge. The first letter of the restaurant name is
  // a clean, consistent emblem.
  const brandInitial = restaurantName.trim().charAt(0).toUpperCase() || "?";
  // Owner-uploaded logo overrides the brand initial when present
  // (settings → "Logo restaurant"). Stored as a public URL on
  // `restaurants.logo_url` and fetched via getMyMemberships.
  const restaurantLogoUrl = active?.restaurant.logo_url ?? null;
  // Defensive: if the saved URL 404s (file deleted from storage
  // outside the app, CDN expiry, etc.), the <img> onError flips this
  // and BOTH the desktop bar AND the mobile drawer fall back to the
  // brand initial — no broken-image icon in the chrome.
  const [logoBroken, setLogoBroken] = useState(false);
  useEffect(() => {
    setLogoBroken(false);
  }, [restaurantLogoUrl]);
  const showLogo = !!restaurantLogoUrl && !logoBroken;
  const roleLabel = active ? roleLabelMap[active.role] ?? active.role : null;

  return (
    <>
      <header className="h-nav bg-black text-white sticky top-0 z-50 border-b border-white/10">
        <div className="h-full px-4 sm:px-6 lg:px-10 mx-auto max-w-grid flex items-center gap-3 sm:gap-5">
          {/* Hamburger — mobile only */}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="md:hidden -ml-1 p-2.5 rounded-md text-white/90 hover:bg-white/10 active:scale-[0.96] transition"
            aria-label={labels.openMenu}
            aria-expanded={mobileOpen}
          >
            <Menu size={24} strokeWidth={2} />
          </button>

          {/* Brand → home. The Link gets explicit text-white so the
              global `<a>` blue rule from globals.css doesn't bleed into
              the brand initial. */}
          <Link
            href="/dashboard"
            className="flex items-center gap-3 min-w-0 group text-white no-underline"
          >
            {showLogo ? (
              // When a logo is present we drop the restaurantName text
              // beside it — wordmark logos already contain the name,
              // and even icon-only logos read as the brand on their
              // own. Showing both was redundant and crowded narrow
              // top bars (the owner reported this on /dashboard).
              // The img carries alt={restaurantName} so screen
              // readers still announce the brand correctly.
              //
              // Auto-width white pill keeps dark-glyph logos legible
              // against the black top bar; h-10 holds the strip
              // height; max-w prevents long wordmark logos from
              // pushing nav items off-screen on narrow desktops.
              // onError triggers the same brand-initial fallback the
              // no-logo branch renders below.
              <span className="h-10 inline-flex items-center bg-white/95 rounded-md px-1.5 shrink-0 ring-1 ring-action-on-dark/25 group-hover:ring-action-on-dark/45 transition-colors">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={restaurantLogoUrl ?? undefined}
                  alt={restaurantName}
                  decoding="async"
                  onError={() => setLogoBroken(true)}
                  className="h-7 w-auto max-w-[160px] sm:max-w-[200px] object-contain"
                />
              </span>
            ) : (
              <>
                <span
                  className="size-10 rounded-md bg-action-on-dark/15 text-action-on-dark flex items-center justify-center text-[18px] font-display font-semibold shrink-0 ring-1 ring-action-on-dark/25 group-hover:bg-action-on-dark/20 transition-colors"
                  aria-hidden="true"
                >
                  {brandInitial}
                </span>
                <span className="font-display font-semibold text-[17px] text-white truncate max-w-[160px] sm:max-w-[280px] leading-none">
                  {restaurantName}
                </span>
              </>
            )}
          </Link>

          {/* Desktop nav */}
          <nav
            aria-label={labels.mainNav}
            className="hidden md:flex items-center gap-1 ml-4 lg:ml-6"
          >
            {navItems.map((item) => {
              const Icon = NAV_ICONS[item.icon];
              const isActive = isActiveLink(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={
                    isActive
                      ? "inline-flex items-center gap-2 h-10 px-3.5 rounded-pill text-caption font-semibold bg-white/15 text-white no-underline"
                      : "inline-flex items-center gap-2 h-10 px-3.5 rounded-pill text-caption font-medium text-white/65 hover:bg-white/10 hover:text-white transition-colors no-underline"
                  }
                >
                  <Icon
                    size={15}
                    strokeWidth={1.75}
                    className={isActive ? "text-action-on-dark" : ""}
                  />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Push the right cluster all the way right */}
          <div className="flex-1" />

          {/* Restaurant switcher (desktop, multi-tenant only) */}
          {memberships.length > 1 && active ? (
            <form
              action={switchRestaurant}
              className="hidden lg:block"
            >
              <select
                name="restaurant_id"
                defaultValue={active.restaurant_id}
                onChange={(e) => e.currentTarget.form?.requestSubmit()}
                className="h-9 rounded-md bg-white/10 text-white text-caption px-3 pr-8 border border-white/15 hover:bg-white/15 focus:outline-none focus:ring-2 focus:ring-action-on-dark/60 max-w-[200px]"
                aria-label={labels.activeRestaurant}
              >
                {memberships.map((m) => (
                  <option
                    key={m.restaurant_id}
                    value={m.restaurant_id}
                    className="text-ink bg-canvas"
                  >
                    {m.restaurant.name}
                  </option>
                ))}
              </select>
            </form>
          ) : null}

          {/* User menu — avatar with dropdown */}
          {user ? (
            <div className="relative" ref={userMenuRef}>
              <button
                type="button"
                onClick={() => setUserMenuOpen((v) => !v)}
                className="flex items-center gap-2 h-11 pl-1 pr-2 rounded-pill hover:bg-white/10 active:scale-[0.97] transition"
                aria-haspopup="menu"
                aria-expanded={userMenuOpen}
                aria-label={labels.accountMenu}
              >
                <span className="size-9 rounded-full bg-action-on-dark text-white flex items-center justify-center text-caption font-semibold ring-2 ring-action-on-dark/30">
                  {userInitial}
                </span>
                <ChevronDown
                  size={15}
                  strokeWidth={2}
                  className={`text-white/70 transition-transform ${
                    userMenuOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {userMenuOpen ? (
                <div
                  role="menu"
                  className="absolute right-0 top-full mt-2 w-64 bg-tile-1 border border-white/10 rounded-md shadow-product overflow-hidden"
                >
                  <div className="px-4 py-3 border-b border-white/10">
                    <p className="text-fine uppercase tracking-wider text-white/45">
                      {labels.signedInAs}
                    </p>
                    <p className="text-caption font-medium truncate mt-0.5">
                      {user.email}
                    </p>
                    {roleLabel ? (
                      <span className="inline-flex items-center mt-2 text-fine uppercase tracking-wider px-2 py-0.5 rounded-sm bg-action-on-dark/15 text-action-on-dark">
                        {roleLabel}
                      </span>
                    ) : null}
                  </div>

                  {/* Restaurant switcher inside menu for narrow viewports */}
                  {memberships.length > 1 && active ? (
                    <div className="px-4 py-3 border-b border-white/10 lg:hidden">
                      <p className="text-fine uppercase tracking-wider text-white/45 mb-1.5">
                        {labels.restaurant}
                      </p>
                      <form action={switchRestaurant}>
                        <select
                          name="restaurant_id"
                          defaultValue={active.restaurant_id}
                          onChange={(e) =>
                            e.currentTarget.form?.requestSubmit()
                          }
                          className="w-full h-9 rounded-md bg-white/10 text-white text-caption px-2 border border-white/15"
                          aria-label={labels.activeRestaurant}
                        >
                          {memberships.map((m) => (
                            <option
                              key={m.restaurant_id}
                              value={m.restaurant_id}
                              className="text-ink bg-canvas"
                            >
                              {m.restaurant.name}
                            </option>
                          ))}
                        </select>
                      </form>
                    </div>
                  ) : null}

                  <form action={signOut}>
                    <button
                      type="submit"
                      role="menuitem"
                      className="w-full px-4 py-3 flex items-center gap-2.5 text-caption text-white/85 hover:bg-white/10 text-left transition-colors"
                    >
                      <LogOut size={15} strokeWidth={1.75} />
                      {labels.signOut}
                    </button>
                  </form>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </header>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="md:hidden fixed inset-0 z-[60]" role="dialog" aria-modal="true">
          <div
            className="absolute inset-0 bg-black/65 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="absolute inset-y-0 left-0 w-[85%] max-w-[340px] bg-tile-1 text-white shadow-product flex flex-col">
            <div className="h-nav flex items-center justify-between px-4 border-b border-white/10 shrink-0">
              <span className="flex items-center gap-3 min-w-0">
                {showLogo ? (
                  // Same logo-replaces-name rule as the desktop bar
                  // above — no double brand identity in the drawer
                  // header. alt={restaurantName} keeps the screen
                  // reader announcement intact.
                  <span className="h-10 inline-flex items-center bg-white/95 rounded-md px-1.5 shrink-0 ring-1 ring-action-on-dark/25">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={restaurantLogoUrl ?? undefined}
                      alt={restaurantName}
                      decoding="async"
                      onError={() => setLogoBroken(true)}
                      className="h-7 w-auto max-w-[180px] object-contain"
                    />
                  </span>
                ) : (
                  <>
                    <span
                      className="size-10 rounded-md bg-action-on-dark/15 text-action-on-dark flex items-center justify-center text-[18px] font-display font-semibold shrink-0 ring-1 ring-action-on-dark/25"
                      aria-hidden="true"
                    >
                      {brandInitial}
                    </span>
                    <span className="font-display font-semibold text-[17px] truncate leading-none">
                      {restaurantName}
                    </span>
                  </>
                )}
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="-mr-2 p-2.5 rounded-md text-white/90 hover:bg-white/10 active:scale-[0.96] transition"
                aria-label={labels.closeMenu}
              >
                <X size={24} strokeWidth={2} />
              </button>
            </div>

            {roleLabel ? (
              <div className="px-4 py-3 border-b border-white/10 shrink-0">
                <p className="text-fine uppercase tracking-wider text-white/45">
                  {labels.role}
                </p>
                <span className="inline-flex items-center mt-1 text-caption font-medium px-2.5 py-1 rounded-sm bg-action-on-dark/15 text-action-on-dark uppercase tracking-wider">
                  {roleLabel}
                </span>
              </div>
            ) : null}

            <nav
              aria-label={labels.mainNav}
              className="flex flex-col py-2 flex-1 overflow-y-auto"
            >
              {navItems.map((item) => {
                const Icon = NAV_ICONS[item.icon];
                const isActive = isActiveLink(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    aria-current={isActive ? "page" : undefined}
                    className={
                      isActive
                        ? "px-4 py-3.5 flex items-center gap-3 text-body font-medium bg-white/10 text-white border-l-2 border-action-on-dark"
                        : "px-4 py-3.5 flex items-center gap-3 text-body text-white/85 hover:bg-white/5 border-l-2 border-transparent transition-colors"
                    }
                  >
                    <Icon
                      size={18}
                      strokeWidth={1.75}
                      className={isActive ? "text-action-on-dark" : "text-white/60"}
                    />
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            {memberships.length > 1 && active ? (
              <div className="border-t border-white/10 px-4 py-3 shrink-0">
                <p className="text-fine uppercase tracking-wider text-white/45 mb-1.5">
                  {labels.restaurant}
                </p>
                <form action={switchRestaurant}>
                  <select
                    name="restaurant_id"
                    defaultValue={active.restaurant_id}
                    onChange={(e) => e.currentTarget.form?.requestSubmit()}
                    className="w-full h-10 rounded-md bg-white/10 text-white text-caption px-3 border border-white/15"
                    aria-label={labels.activeRestaurant}
                  >
                    {memberships.map((m) => (
                      <option
                        key={m.restaurant_id}
                        value={m.restaurant_id}
                        className="text-ink bg-canvas"
                      >
                        {m.restaurant.name}
                      </option>
                    ))}
                  </select>
                </form>
              </div>
            ) : null}

            {user ? (
              <div className="border-t border-white/10 px-4 py-3 flex items-center gap-3 shrink-0">
                <span className="size-9 rounded-full bg-action-on-dark text-white flex items-center justify-center text-caption font-semibold shrink-0">
                  {userInitial}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-fine uppercase tracking-wider text-white/45">
                    {labels.signedInAs}
                  </p>
                  <p className="text-caption text-white/90 truncate">
                    {user.email}
                  </p>
                </div>
                <form action={signOut}>
                  <button
                    type="submit"
                    className="p-2 rounded-md text-white/85 hover:bg-white/10 active:scale-[0.96] transition"
                    aria-label={labels.signOut}
                  >
                    <LogOut size={18} strokeWidth={1.75} />
                  </button>
                </form>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
