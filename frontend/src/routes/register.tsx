import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";

export const Route = createFileRoute("/register")({ component: RegisterPage });

const schema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});
type FormValues = z.infer<typeof schema>;

function RegisterPage() {
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const form = useForm<FormValues>({ resolver: zodResolver(schema) });
  const registerMutation = trpc.auth.register.useMutation({
    onSuccess: async () => {
      await utils.auth.me.invalidate();
      navigate({ to: "/" });
    },
  });

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4">
      <div className="w-full max-w-sm bg-card border border-border rounded-xl p-10">
        <h1 className="font-heading text-3xl tracking-[0.28em] uppercase text-primary text-center mb-1">
          Ritual
        </h1>
        <p className="text-sm text-muted-foreground text-center mb-8">
          Build the discipline that defines you.
        </p>
        <Form {...form}>
          <form className="space-y-4" onSubmit={form.handleSubmit((data) => registerMutation.mutate(data))}>
            <FormField control={form.control} name="email" render={({ field }) => (
              <FormItem>
                <FormLabel>Email</FormLabel>
                <FormControl><Input type="email" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="password" render={({ field }) => (
              <FormItem>
                <FormLabel>Password</FormLabel>
                <FormControl><Input type="password" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            {registerMutation.error && <p className="text-sm text-destructive">{registerMutation.error.message}</p>}
            <Button type="submit" className="w-full" disabled={registerMutation.isPending}>
              {registerMutation.isPending ? "Creating…" : "Register"}
            </Button>
          </form>
        </Form>
        <p className="text-sm text-muted-foreground mt-6 text-center">
          Have an account? <Link to="/login" className="text-primary underline underline-offset-4">Log in</Link>
        </p>
      </div>
    </div>
  );
}
