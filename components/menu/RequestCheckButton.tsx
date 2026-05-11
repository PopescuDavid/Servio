"use client";

// Diner-facing "Cere nota" button.
//
// Lives in the sticky header. Tapping it opens a small bottom sheet where
// the diner picks Card / Cash and (optionally) leaves a note, then sends
// the alert to the waiter via the `requestCheck` server action.
//
// We send the local cart total along as context — the waiter sees it on
// the notification, so they walk to the table already knowing the bill.

import { useState, useTransition } from "react";
import { Receipt, X } from "lucide-react";

import { requestCheck } from "@/lib/staff/actions";
import { useCart, lineTotalBani } from "./CartProvider";
import { useLocale } from "./LocaleProvider";

type Props = {
  slug: string;
  tableCode: string;
  taxRateBps: number;
  serviceChargeBps: number;
  acceptsCard: boolean;
  acceptsCash: boolean;
};

type Status =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "success"; message: string }
  | { kind: "error"; message: string };

export function RequestCheckButton({
  slug,
  tableCode,
  taxRateBps,
  serviceChargeBps,
  acceptsCard,
  acceptsCash,
}: Props) {
  const { items } = useCart();
  const { formatPrice } = useLocale();
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<"card" | "cash" | "">(
    acceptsCard ? "card" : acceptsCash ? "cash" : ""
  );
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [, startTransition] = useTransition();

  const cartSubtotal = items.reduce((s, l) => s + lineTotalBani(l), 0);
  const service =
    serviceChargeBps > 0
      ? Math.round((cartSubtotal * serviceChargeBps) / 10000)
      : 0;
  const grandTotal = cartSubtotal + service;
  void taxRateBps; // VAT is already inclusive in cart prices

  const submit = () => {
    if (status.kind === "sending") return;
    setStatus({ kind: "sending" });
    const fd = new FormData();
    fd.append("slug", slug);
    fd.append("tableCode", tableCode);
    if (grandTotal > 0) fd.append("total_bani", String(grandTotal));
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
          message: "Conexiune slabă. Reîncearcă.",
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
        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-pill bg-ink text-white text-caption font-medium hover:bg-ink/90"
        aria-label="Cere nota"
      >
        <Receipt size={15} strokeWidth={1.75} />
        <span className="hidden sm:inline">Cere nota</span>
        <span className="sm:hidden">Nota</span>
      </button>

      {open ? (
        <Sheet
          onClose={() => {
            if (status.kind !== "sending") setOpen(false);
          }}
        >
          <header className="flex items-center justify-between">
            <div>
              <h3 className="text-tagline font-display font-semibold">
                Cere nota
              </h3>
              <p className="text-fine text-ink-muted mt-0.5">
                Masa {tableCode}
                {grandTotal > 0 ? ` · ${formatPrice(grandTotal)}` : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (status.kind !== "sending") setOpen(false);
              }}
              aria-label="Închide"
              className="w-9 h-9 rounded-full flex items-center justify-center text-ink-muted hover:bg-parchment"
            >
              <X size={18} strokeWidth={1.75} />
            </button>
          </header>

          {acceptsCard || acceptsCash ? (
            <div className="mt-5">
              <p className="text-caption text-ink-80 mb-2">
                Plătești cu
              </p>
              <div className="grid grid-cols-2 gap-2">
                {acceptsCard ? (
                  <Chip
                    active={method === "card"}
                    onClick={() => setMethod("card")}
                    label="Card"
                  />
                ) : null}
                {acceptsCash ? (
                  <Chip
                    active={method === "cash"}
                    onClick={() => setMethod("cash")}
                    label="Cash"
                  />
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="mt-4">
            <label className="text-caption text-ink-80">
              Mențiune (opțional)
              <input
                value={note}
                onChange={(e) => setNote(e.target.value.slice(0, 200))}
                placeholder="ex. „Două facturi separate"
                className="w-full mt-1.5 h-11 px-3 bg-canvas border border-hairline rounded-sm text-body placeholder:text-ink-muted focus:outline-none focus:border-action"
              />
            </label>
          </div>

          <button
            type="button"
            disabled={status.kind === "sending"}
            onClick={submit}
            className="mt-5 w-full h-12 rounded-pill bg-action text-white text-body font-medium disabled:opacity-60"
          >
            {status.kind === "sending"
              ? "Se trimite…"
              : status.kind === "success"
                ? "Trimis ✓"
                : "Trimite chelnerului"}
          </button>

          {status.kind === "success" ? (
            <p className="mt-3 text-caption text-action text-center">
              {status.message}
            </p>
          ) : null}
          {status.kind === "error" ? (
            <p className="mt-3 text-caption text-[#b8331d] text-center">
              {status.message}
            </p>
          ) : null}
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
  return (
    <div className="fixed inset-0 z-[2000] flex items-end sm:items-center justify-center">
      <button
        type="button"
        onClick={onClose}
        aria-label="Închide"
        className="absolute inset-0 bg-black/40"
      />
      <div className="relative bg-canvas w-full sm:max-w-md rounded-t-lg sm:rounded-lg p-5 sm:p-6 shadow-product">
        {children}
      </div>
    </div>
  );
}
