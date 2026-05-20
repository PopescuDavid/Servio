"use client";

// Diner-facing "Cere nota" button.
//
// Lives in the sticky header. Tapping it opens a small bottom sheet where
// the diner picks Card / Cash and (optionally) leaves a note, then sends
// the alert to the waiter via the `requestCheck` server action.
//
// We send the local cart total along as context — the waiter sees it on
// the notification, so they walk to the table already knowing the bill.

import { useEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

import { requestCheck } from "@/lib/staff/actions";
import type { SessionBill } from "@/lib/orders/session-bill";
import { useLocale } from "./LocaleProvider";

type Props = {
  slug: string;
  tableCode: string;
  taxRateBps: number;
  serviceChargeBps: number;
  acceptsCard: boolean;
  acceptsCash: boolean;
  sessionBill: SessionBill | null;
};

type Status =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "success"; message: string }
  | { kind: "error"; message: string };

export function RequestCheckButton({
  slug,
  tableCode,
  acceptsCard,
  acceptsCash,
  sessionBill,
}: Props) {
  const { t, formatPrice } = useLocale();
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<"card" | "cash" | "">(
    acceptsCard ? "card" : acceptsCash ? "cash" : ""
  );
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [, startTransition] = useTransition();

  // Bill is now AUTHORITATIVE from the server. After placeOrder the page
  // calls router.refresh() and a fresh sessionBill arrives as a prop.
  const grandTotal = sessionBill?.totalBani ?? 0;
  const itemCount = sessionBill?.itemCount ?? 0;
  const orderCount = sessionBill?.orderCount ?? 0;
  const hasOrders = orderCount > 0;

  const submit = () => {
    if (status.kind === "sending") return;
    if (!hasOrders) return;
    setStatus({ kind: "sending" });
    const fd = new FormData();
    fd.append("slug", slug);
    fd.append("tableCode", tableCode);
    if (method) fd.append("payment_method", method);
    if (note.trim()) fd.append("note", note.trim());

    startTransition(async () => {
      try {
        const result = await requestCheck(fd);
        if (result.ok) {
          setStatus({
            kind: "success",
            message: result.message || "Chelnerul a fost anunțat.",
          });
          setTimeout(() => {
            setOpen(false);
            setStatus({ kind: "idle" });
            setNote("");
          }, 1800);
        } else {
          setStatus({
            kind: "error",
            message: result.error || "Eroare. Reîncearcă.",
          });
        }
      } catch {
        setStatus({
          kind: "error",
          message: t("weak_connection"),
        });
      }
    });
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          setStatus({ kind: "idle" });
        }}
        className="inline-flex items-center justify-center h-10 px-5 rounded-pill bg-ink text-white text-caption font-semibold tracking-[-0.005em] hover:bg-ink-80 transition-colors shadow-[0_6px_18px_-6px_rgba(0,0,0,0.35)]"
        aria-label={t("request_check_button")}
      >
        {t("request_check_button")}
      </button>

      {open ? (
        <Sheet
          onClose={() => {
            if (status.kind !== "sending") setOpen(false);
          }}
        >
          <header className="shrink-0 flex items-center justify-between">
            <div>
              <h3 className="text-tagline font-display font-semibold">
                {t("my_check")}
              </h3>
              <p className="text-caption text-ink-muted mt-1">
                {t("table_label")} {tableCode}
                {hasOrders
                  ? ` · ${t("order", { n: orderCount })} · ${t("item", { n: itemCount })}`
                  : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (status.kind !== "sending") setOpen(false);
              }}
              aria-label={t("close")}
              className="w-9 h-9 rounded-full flex items-center justify-center text-ink-muted hover:bg-parchment"
            >
              <X size={18} strokeWidth={1.75} />
            </button>
          </header>

          {!hasOrders ? (
            <div className="flex-1 overflow-y-auto mt-6 text-center text-ink-muted text-body">
              {t("no_orders_yet")}
              <div className="text-caption mt-1">{t("no_orders_yet_hint")}</div>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto -mx-5 sm:-mx-6 px-5 sm:px-6 mt-4">
              {sessionBill?.orders.map((order, idx) => (
                <div key={order.id} className="mb-4 last:mb-0">
                  <div className="text-body font-semibold text-ink-80 mb-1.5">
                    {t("order_number")} {idx + 1}
                  </div>
                  <ul className="space-y-2">
                    {order.lines.map((line) => (
                      <li
                        key={line.id}
                        className="flex justify-between gap-3 text-body leading-snug"
                      >
                        <span className="flex-1 min-w-0">
                          <span className="text-ink">
                            {line.quantity > 1 ? `${line.quantity}× ` : ""}
                            {line.name}
                          </span>
                          {line.selections.length > 0 ? (
                            <span className="text-ink-muted">
                              {" · "}
                              {line.selections
                                .map((s) => s.label)
                                .join(" · ")}
                            </span>
                          ) : null}
                        </span>
                        <span className="text-ink whitespace-nowrap tabular-nums">
                          {formatPrice(line.lineTotalBani)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}

              <div className="mt-4 pt-3 border-t border-hairline space-y-1.5 text-body">
                <div className="flex justify-between text-ink-muted">
                  <span>{t("subtotal_excl_vat")}</span>
                  <span className="tabular-nums">{formatPrice(sessionBill?.subtotalBani ?? 0)}</span>
                </div>
                <div className="flex justify-between text-ink-muted">
                  <span>{t("vat")}</span>
                  <span className="tabular-nums">{formatPrice(sessionBill?.taxBani ?? 0)}</span>
                </div>
                {(sessionBill?.serviceChargeBani ?? 0) > 0 ? (
                  <div className="flex justify-between text-ink-muted">
                    <span>{t("service")}</span>
                    <span className="tabular-nums">{formatPrice(sessionBill?.serviceChargeBani ?? 0)}</span>
                  </div>
                ) : null}
                <div className="flex justify-between text-tagline font-display text-ink font-semibold pt-1">
                  <span>{t("total")}</span>
                  <span className="tabular-nums">{formatPrice(grandTotal)}</span>
                </div>
              </div>

              {acceptsCard || acceptsCash ? (
                <div className="mt-5">
                  <p className="text-body text-ink-80 font-medium mb-2">{t("paying_with")}</p>
                  <div className="grid grid-cols-2 gap-2">
                    {acceptsCard ? (
                      <Chip
                        active={method === "card"}
                        onClick={() => setMethod("card")}
                        label={t("pay_with_card")}
                      />
                    ) : null}
                    {acceptsCash ? (
                      <Chip
                        active={method === "cash"}
                        onClick={() => setMethod("cash")}
                        label={t("pay_with_cash")}
                      />
                    ) : null}
                  </div>
                </div>
              ) : null}

              <div className="mt-5 mb-2">
                <label className="text-body text-ink-80 font-medium">
                  {t("note_optional")}
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value.slice(0, 200))}
                    placeholder={t("note_placeholder")}
                    className="w-full mt-1.5 h-12 px-3 bg-canvas border border-hairline rounded-sm text-body placeholder:text-ink-muted focus:outline-none focus:border-action"
                  />
                </label>
              </div>
            </div>
          )}

          <div className="shrink-0 pt-4 mt-1 border-t border-hairline/60">
            <button
              type="button"
              disabled={status.kind === "sending" || !hasOrders}
              onClick={submit}
              className="w-full h-12 rounded-pill bg-ink text-white text-body font-semibold tracking-[-0.005em] shadow-[0_8px_22px_-8px_rgba(0,0,0,0.4)] hover:bg-ink-80 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {status.kind === "sending"
                ? t("sending")
                : status.kind === "success"
                  ? t("sent_check")
                  : hasOrders
                    ? `${t("request_check_button")} · ${formatPrice(grandTotal)}`
                    : t("place_order_first")}
            </button>

            {status.kind === "success" ? (
              <p className="mt-3 text-caption text-ink text-center">
                {status.message}
              </p>
            ) : null}
            {status.kind === "error" ? (
              <p className="mt-3 text-caption text-[#b8331d] text-center">
                {status.message}
              </p>
            ) : null}
          </div>
        </Sheet>
      ) : null}
    </>
  );
}

function Chip({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-11 rounded-sm border text-body transition-colors ${
        active
          ? "bg-ink text-white border-ink"
          : "bg-canvas text-ink border-hairline hover:bg-pearl"
      }`}
    >
      {label}
    </button>
  );
}

function Sheet({
  children,
  onClose,
}: {
  children: React.ReactNode;
  onClose: () => void;
}) {
  // RequestCheckButton is rendered inside RestaurantHeader, which uses
  // `backdrop-filter` for its frosted-glass look. Per the CSS spec, any
  // element with backdrop-filter becomes the containing block for
  // `position: fixed` descendants — so without a portal, this sheet
  // would be clipped to the 64px-tall header strip and only that strip
  // would darken. Mounting to document.body escapes the header's
  // containing block and the overlay covers the whole viewport.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  if (!mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[2000] flex items-end sm:items-center justify-center sm:p-6">
      <button
        type="button"
        onClick={onClose}
        aria-label="Închide"
        className="absolute inset-0 bg-black/65 backdrop-blur-md"
      />
      <div
        className="relative bg-canvas w-full max-w-md sm:rounded-lg rounded-t-lg p-5 sm:p-6 shadow-product flex flex-col"
        style={{
          maxHeight: "calc(100dvh - env(safe-area-inset-top))",
          paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))",
        }}
      >
        {children}
      </div>
    </div>,
    document.body
  );
}
