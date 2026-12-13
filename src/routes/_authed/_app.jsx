import { createFileRoute, Outlet } from "@tanstack/react-router";
import AppShell from "@/components/app/AppShell";

export const Route = createFileRoute("/_authed/_app")({
  component: AuthedAppLayout,
});

function AuthedAppLayout() {
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}