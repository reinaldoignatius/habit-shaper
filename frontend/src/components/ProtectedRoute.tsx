import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { trpc } from "@/lib/trpc";

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const me = trpc.auth.me.useQuery(undefined, { retry: false });

  useEffect(() => {
    if (me.isError) navigate({ to: "/login" });
  }, [me.isError, navigate]);

  if (me.isLoading) return <div className="text-muted-foreground">Loading…</div>;
  if (!me.data) return null;
  return <>{children}</>;
}
