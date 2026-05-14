import { redirect } from "next/navigation";

// Team management was folded into the consolidated Settings page. We keep
// /dashboard/team as a permanent redirect so bookmarks, push-notification
// CTAs, and old emails keep working.
export const dynamic = "force-dynamic";

export default function TeamPageRedirect() {
  redirect("/dashboard/settings");
}
