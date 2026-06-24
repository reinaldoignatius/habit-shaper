import { createRootRoute, Outlet } from "@tanstack/react-router";
import { Nav } from "@/components/Nav";

export const Route = createRootRoute({
  component: () => (
    <div className="min-h-screen">
      <Nav />
      <main className="max-w-5xl mx-auto px-8 py-8">
        <Outlet />
      </main>
    </div>
  ),
});
