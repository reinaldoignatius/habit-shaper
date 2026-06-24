import { Link, useNavigate } from "@tanstack/react-router";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";

export function Nav() {
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const me = trpc.auth.me.useQuery(undefined, { retry: false });
  const logout = trpc.auth.logout.useMutation({
    onSuccess: () => {
      utils.auth.me.reset();
      navigate({ to: "/login" });
    },
  });

  if (!me.data) return null;

  return (
    <nav className="border-b border-border">
      <div className="max-w-5xl mx-auto px-8 h-16 flex items-center gap-6">
        <Link
          to="/"
          className="font-heading text-xl tracking-[0.22em] uppercase text-primary mr-2"
        >
          Ritual
        </Link>
        <span className="w-px h-4 bg-border" />
        <Link to="/" className="text-sm text-muted-foreground [&.active]:text-foreground [&.active]:border-b [&.active]:border-primary [&.active]:pb-0.5">
          Dashboard
        </Link>
        <Link to="/habits" className="text-sm text-muted-foreground [&.active]:text-foreground [&.active]:border-b [&.active]:border-primary [&.active]:pb-0.5">
          Habits
        </Link>
        <Link to="/goals" className="text-sm text-muted-foreground [&.active]:text-foreground [&.active]:border-b [&.active]:border-primary [&.active]:pb-0.5">
          Goals
        </Link>
        <Button variant="ghost" size="sm" className="ml-auto text-muted-foreground" onClick={() => logout.mutate()}>
          Logout
        </Button>
      </div>
    </nav>
  );
}
