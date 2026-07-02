import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { PageHeader } from "@/components/page-header";
import { toast } from "sonner";
import { currency, fmtDate } from "@/lib/format";
import { Plus, Pencil, Trash2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/memberships")({
  head: () => ({ meta: [{ title: "Memberships — VOLT" }] }),
  component: Memberships,
});

function Memberships() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", description: "", duration_days: 30, price: 0 });
  const [editId, setEditId] = useState<string | null>(null);

  const { data: plans = [] } = useQuery({
    queryKey: ["plans"],
    queryFn: async () => (await supabase.from("membership_plans").select("*").order("duration_days")).data ?? [],
  });

  const { data: memberships = [] } = useQuery({
    queryKey: ["memberships-all"],
    queryFn: async () => (await supabase.from("memberships").select("*, members(full_name, member_code), membership_plans(name)").order("end_date", { ascending: false })).data ?? [],
  });

  const createPlan = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("membership_plans").insert({ ...form, active: true });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Plan created"); setOpen(false); qc.invalidateQueries({ queryKey: ["plans"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const togglePlan = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      await supabase.from("membership_plans").update({ active: !active }).eq("id", id);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["plans"] }),
  });

  const savePlan = useMutation({
    mutationFn: async () => {
      if (editId) {
        const { error } = await supabase.from("membership_plans").update(form).eq("id", editId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("membership_plans").insert({ ...form, active: true });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(editId ? "Plan updated" : "Plan created");
      setOpen(false); setEditId(null);
      setForm({ name: "", description: "", duration_days: 30, price: 0 });
      qc.invalidateQueries({ queryKey: ["plans"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deletePlan = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("membership_plans").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Plan deleted"); qc.invalidateQueries({ queryKey: ["plans"] }); },
    onError: (e: Error) => toast.error(e.message + " (in use by existing memberships?)"),
  });

  return (
    <div>
      <PageHeader title="Memberships" description="Manage plans and all active memberships" />
      <Tabs defaultValue="active">
        <TabsList>
          <TabsTrigger value="active">All Memberships</TabsTrigger>
          <TabsTrigger value="plans">Plans</TabsTrigger>
        </TabsList>
        <TabsContent value="active">
          <Card className="mt-4 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left">
                <tr><th className="p-3">Member</th><th className="p-3">Plan</th><th className="p-3">Start</th><th className="p-3">End</th><th className="p-3">Paid</th><th className="p-3">Status</th></tr>
              </thead>
              <tbody>
                {memberships.map((m) => {
                  const mem = m.members as unknown as { full_name: string; member_code: string } | null;
                  const plan = m.membership_plans as unknown as { name: string } | null;
                  const expired = new Date(m.end_date) < new Date();
                  return (
                    <tr key={m.id} className="border-t border-border">
                      <td className="p-3">{mem?.full_name} <span className="text-muted-foreground text-xs">({mem?.member_code})</span></td>
                      <td className="p-3">{plan?.name}</td>
                      <td className="p-3">{fmtDate(m.start_date)}</td>
                      <td className="p-3">{fmtDate(m.end_date)}</td>
                      <td className="p-3">{currency(m.price_paid)}</td>
                      <td className="p-3"><Badge variant={m.status === "active" && !expired ? "default" : "secondary"}>{expired && m.status === "active" ? "expired" : m.status}</Badge></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        </TabsContent>
        <TabsContent value="plans">
          <div className="flex justify-end mt-4">
            <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) { setEditId(null); setForm({ name: "", description: "", duration_days: 30, price: 0 }); } }}>
              <DialogTrigger asChild><Button className="volt-glow" onClick={() => setEditId(null)}><Plus className="w-4 h-4 mr-1" /> New Plan</Button></DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>{editId ? "Edit Plan" : "New Plan"}</DialogTitle></DialogHeader>
                <div className="space-y-3">
                  <div><Label>Name</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
                  <div><Label>Description</Label><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
                  <div className="grid grid-cols-2 gap-3">
                    <div><Label>Duration (days)</Label><Input type="number" value={form.duration_days} onChange={(e) => setForm({ ...form, duration_days: +e.target.value })} /></div>
                    <div><Label>Price</Label><Input type="number" step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: +e.target.value })} /></div>
                  </div>
                </div>
                <DialogFooter><Button className="volt-glow" onClick={() => savePlan.mutate()}>{editId ? "Save" : "Create"}</Button></DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
          <div className="grid md:grid-cols-3 gap-4 mt-4">
            {plans.map((p) => (
              <Card key={p.id} className="p-5">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="font-bold text-lg">{p.name}</div>
                    <div className="text-sm text-muted-foreground">{p.description}</div>
                  </div>
                  <Badge variant={p.active ? "default" : "secondary"}>{p.active ? "Active" : "Inactive"}</Badge>
                </div>
                <div className="mt-3 text-3xl font-bold text-primary">{currency(p.price)}</div>
                <div className="text-xs text-muted-foreground">{p.duration_days} days</div>
                <div className="flex gap-2 mt-3">
                  <Button variant="outline" size="sm" className="flex-1" onClick={() => togglePlan.mutate({ id: p.id, active: p.active })}>
                    {p.active ? "Deactivate" : "Activate"}
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => {
                    setEditId(p.id);
                    setForm({ name: p.name, description: p.description ?? "", duration_days: p.duration_days, price: Number(p.price) });
                    setOpen(true);
                  }}><Pencil className="w-3 h-3" /></Button>
                  <Button variant="destructive" size="sm" onClick={() => confirm(`Delete "${p.name}"?`) && deletePlan.mutate(p.id)}>
                    <Trash2 className="w-3 h-3" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}