import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";
import AdminShell from "@/components/admin/AdminShell";
import { getMyProfile } from "@/lib/api/core";

export const Route = createFileRoute("/_authed/admin")({
  loader: () => getMyProfile(),
  component: AdminLayout,
});

function AdminLayout() {
  const me = Route.useLoaderData();

  if (!me?.isStaff) {
    return (
      <div className="mx-auto flex min-h-[100dvh] max-w-md flex-col items-center justify-center px-6 text-center">
        <div className="grid h-14 w-14 place-items-center rounded-full border border-err/30 bg-err/10">
          <ShieldAlert className="h-6 w-6 text-err" />
        </div>
        <h1 className="fv-display mt-5 text-[32px] text-chalk">Staff access only</h1>
        <p className="mt-2 text-[12px] leading-relaxed text-muted-foreground">
          This console is limited to event organisers and moderators. Ask an administrator to set your
          staff role.
        </p>
        <Link
          to="/"
          className="fv-tap mt-6 rounded-full bg-lime px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.14em] text-ink"
        >
          Back to the app
        </Link>
      </div>
    );
  }

  return (
    <AdminShell profile={me.profile}>
      <Outlet />
    </AdminShell>
  );
}