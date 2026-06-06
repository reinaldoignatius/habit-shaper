import { createTRPCReact } from "@trpc/react-query";
import { httpBatchLink, TRPCClientError } from "@trpc/client";
import { observable } from "@trpc/server/observable";
import type { TRPCLink } from "@trpc/client";
import type { AppRouter } from "@backend/trpc/router";
import type { inferRouterOutputs } from "@trpc/server";

export const trpc = createTRPCReact<AppRouter>();
export type RouterOutputs = inferRouterOutputs<AppRouter>;

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

const authRedirectLink: TRPCLink<AppRouter> = () => {
  return ({ next, op }) =>
    observable((observer) => {
      const unsub = next(op).subscribe({
        next: (v) => observer.next(v),
        complete: () => observer.complete(),
        error: (err) => {
          if (
            err instanceof TRPCClientError &&
            err.data?.code === "UNAUTHORIZED" &&
            !op.path.startsWith("auth.")
          ) {
            if (window.location.pathname !== "/login") {
              window.location.href = "/login";
            }
          }
          observer.error(err);
        },
      });
      return unsub;
    });
};

export function makeTrpcClient() {
  return trpc.createClient({
    links: [
      authRedirectLink,
      httpBatchLink({
        url: `${API_URL}/trpc`,
        fetch(url, options) {
          return fetch(url, { ...options, credentials: "include" });
        },
      }),
    ],
  });
}
