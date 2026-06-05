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
      <div className="max-w-4xl mx-auto px-6 h-14 flex items-center gap-6">
        <Link to="/" className="font-semibold">Habit Shaper</Link>
        <Link to="/" className="[&.active]:font-medium">Dashboard</Link>
        <Link to="/habits" className="[&.active]:font-medium">Habits</Link>
        <Link to="/goals" className="[&.active]:font-medium">Goals</Link>
        <Button variant="ghost" size="sm" className="ml-auto" onClick={() => logout.mutate()}>
          Logout
        </Button>
      </div>
    </nav>
  );
}
