import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/page-header";
import { fmtDateTime } from "@/lib/format";
import { Bell, CheckCheck } from "lucide-react";

export const Route = createFileRoute("/_authenticated/notifications")({
  head: () => ({ meta: [{ title: "Notifications — VOLT" }] }),
  component: Notifications,
});

function Notifications() {
  const qc = useQueryClient();
  const { data: items = [] } = useQuery({
    queryKey: ["notifications"],
    queryFn: async () => (await supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(100)).data ?? [],
  });

  const markAll = useMutation({
    mutationFn: async () => {
      await supabase.from("notifications").update({ read: true }).eq("read", false);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const markOne = useMutation({
    mutationFn: async (id: string) => { await supabase.from("notifications").update({ read: true }).eq("id", id); },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });

  return (
    <div>
      <PageHeader title="Notifications" actions={
        <Button variant="outline" onClick={() => markAll.mutate()}><CheckCheck className="w-4 h-4 mr-1" /> Mark all read</Button>
      } />
      <div className="space-y-2">
        {items.length === 0 && <Card className="p-8 text-center text-muted-foreground">No notifications</Card>}
        {items.map((n) => (
          <Card key={n.id} className={`p-4 flex items-start justify-between ${!n.read ? "border-primary/50" : ""}`}>
            <div className="flex gap-3">
              <Bell className="w-5 h-5 text-primary mt-0.5" />
              <div>
                <div className="font-medium">{n.title} {!n.read && <Badge className="ml-2" variant="default">new</Badge>}</div>
                <div className="text-sm text-muted-foreground">{n.message}</div>
                <div className="text-xs text-muted-foreground mt-1">{fmtDateTime(n.created_at)} · {n.type}</div>
              </div>
            </div>
            {!n.read && <Button size="sm" variant="ghost" onClick={() => markOne.mutate(n.id)}>Mark read</Button>}
          </Card>
        ))}
      </div>
    </div>
  );
}