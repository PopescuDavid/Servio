"use client";

// Single row in the team list. Handles role change + remove + resend
// invite. All three use server actions; the JS here exists only for the
// confirm() dialog on remove (HTML5 forms can't do that natively).

import {
  changeMemberRole,
  removeMember,
  resendInvite,
} from "@/lib/dashboard/team-actions";
import type { TeamMember } from "@/lib/dashboard/team";
import type { Database } from "@/lib/database.types";

type MemberRole = Database["public"]["Enums"]["member_role"];

const ROLE_LABEL: Record<MemberRole, string> = {
  owner: "Owner",
  manager: "Manager",
  waiter: "Chelner",
  kitchen: "Bucătărie",
  bar: "Bar",
};

export function MemberRow({
  member,
  isSelf,
}: {
  member: TeamMember;
  isSelf: boolean;
}) {
  const isOwner = member.role === "owner";

  // Owner rows have zero actions, so we can keep them as a single line.
  // Non-owner rows on mobile let the actions wrap below the email — the
  // role select alone is ~110px which doesn't fit next to a long email
  // on a 360px viewport, and crowding "Retrimite"/"Șterge" after it
  // pushed the email into a 2-char truncation.
  const hasActions = !isSelf && !isOwner;

  return (
    <li
      className={
        "flex gap-3 px-4 sm:px-5 py-3 min-w-0 " +
        (hasActions
          ? "flex-col sm:flex-row sm:items-center"
          : "items-center")
      }
    >
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0">
          <span className="text-body text-ink truncate">{member.email}</span>
          {isSelf ? (
            <span className="text-fine text-ink-muted">(tu)</span>
          ) : null}
          {member.invitedNotConfirmed ? (
            <span className="text-fine text-action bg-action/10 px-2 py-0.5 rounded-pill">
              Invitație trimisă
            </span>
          ) : null}
        </div>
        <p className="text-fine text-ink-muted">
          {ROLE_LABEL[member.role]} · adăugat{" "}
          {new Date(member.createdAt).toLocaleDateString("ro-RO", {
            day: "numeric",
            month: "short",
            year: "numeric",
            // Force timezone so SSR (UTC) and client (Europe/Bucharest)
            // format the same day; without this, a timestamp near midnight
            // UTC could fall on different days server vs client → hydration
            // mismatch like `12 mai 2026` vs `13 mai 2026`.
            timeZone: "Europe/Bucharest",
          })}
        </p>
      </div>

      {hasActions || (member.invitedNotConfirmed && !isSelf) ? (
        <div className="flex items-center gap-2 flex-wrap">
          {hasActions ? (
            <form action={changeMemberRole}>
              <input type="hidden" name="member_id" value={member.id} />
              <select
                name="role"
                defaultValue={member.role}
                onChange={(e) => {
                  if (member.role !== e.target.value) {
                    e.currentTarget.form?.requestSubmit();
                  }
                }}
                className="h-9 px-2 text-caption rounded-sm border border-hairline bg-canvas focus:outline-none focus:border-action"
              >
                <option value="manager">Manager</option>
                <option value="waiter">Chelner</option>
                <option value="kitchen">Bucătărie</option>
                <option value="bar">Bar</option>
              </select>
            </form>
          ) : null}

          {member.invitedNotConfirmed && !isSelf ? (
            <form action={resendInvite}>
              <input type="hidden" name="email" value={member.email} />
              <button
                type="submit"
                className="text-fine text-action hover:underline px-2 h-9"
              >
                Retrimite
              </button>
            </form>
          ) : null}

          {hasActions ? (
            <form
              action={removeMember}
              onSubmit={(e) => {
                if (
                  !window.confirm(
                    `Ștergi ${member.email} din echipă? Contul lor rămâne, doar pierde accesul la acest restaurant.`
                  )
                ) {
                  e.preventDefault();
                }
              }}
            >
              <input type="hidden" name="member_id" value={member.id} />
              <button
                type="submit"
                className="text-fine text-[#b8331d] hover:underline px-2 h-9"
              >
                Șterge
              </button>
            </form>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
