import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "VOLT — Gym Management ERP" }] }),
  beforeLoad: () => {
    throw redirect({ to: "/dashboard" });
  },
});
