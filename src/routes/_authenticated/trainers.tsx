import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { PageHeader } from "@/components/page-header";
import { toast } from "sonner";
import { Plus } from "lucide-react";

export const Route = createFileRoute("/_authenticated/trainers")({
  head: () => ({ meta: [{ title: "Trainers — VOLT" }] }),
  component: Trainers,
});

function Trainers() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ full_name: "", email: "", phone: "", specialty: "", bio: "" });

  const { data: trainers = [] } = useQuery({
    queryKey: ["trainers"],
    queryFn: async () => (await supabase.from("trainers").select("*").order("full_name")).data ?? [],
  });

  const create = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("trainers").insert({ ...form, active: true });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Trainer added"); setOpen(false); qc.invalidateQueries({ queryKey: ["trainers"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggle = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      await supabase.from("trainers").update({ active: !active }).eq("id", id);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["trainers"] }),
  });

  return (
    <div>
      <PageHeader title="Trainers" description="Coach and personal trainer directory" actions={
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button className="volt-glow"><Plus className="w-4 h-4 mr-1" /> New Trainer</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>New Trainer</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div><Label>Full name *</Label><Input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Email</Label><Input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
                <div><Label>Phone</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
              </div>
              <div><Label>Specialty</Label><Input value={form.specialty} onChange={(e) => setForm({ ...form, specialty: e.target.value })} /></div>
              <div><Label>Bio</Label><Textarea value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} /></div>
            </div>
            <DialogFooter><Button className="volt-glow" onClick={() => create.mutate()} disabled={!form.full_name}>Create</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      } />
      <div className="grid md:grid-cols-3 gap-4">
        {trainers.map((t) => (
          <Card key={t.id} className="p-5">
            <div className="flex items-start justify-between">
              <div>
                <div className="font-bold text-lg">{t.full_name}</div>
                <div className="text-sm text-primary">{t.specialty ?? "General"}</div>
              </div>
              <Badge variant={t.active ? "default" : "secondary"}>{t.active ? "Active" : "Inactive"}</Badge>
            </div>
            <div className="text-sm text-muted-foreground mt-3">{t.bio}</div>
            <div className="text-xs text-muted-foreground mt-3">
              {t.email} · {t.phone}
            </div>
            <Button variant="outline" size="sm" className="mt-3 w-full" onClick={() => toggle.mutate({ id: t.id, active: t.active })}>
              {t.active ? "Deactivate" : "Activate"}
            </Button>
          </Card>
        ))}
      </div>
    </div>
  );
}