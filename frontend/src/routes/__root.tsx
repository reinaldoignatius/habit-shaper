import { createRootRoute, Outlet } from "@tanstack/react-router";
import { Nav } from "@/components/Nav";

export const Route = createRootRoute({
  component: () => (
    <div className="min-h-screen">
      <Nav />
      <main className="max-w-4xl mx-auto p-6">
        <Outlet />
      </main>
    </div>
  ),
});
