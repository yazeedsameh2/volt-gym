import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { PageHeader } from "@/components/page-header";
import { toast } from "sonner";
import { currency, fmtDateTime } from "@/lib/format";
import { generateReceipt } from "@/lib/pdf-utils";
import { Plus, Printer, Search } from "lucide-react";

export const Route = createFileRoute("/_authenticated/payments")({
  head: () => ({ meta: [{ title: "Payments — VOLT" }] }),
  component: Payments,
});

function Payments() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState({ member_id: "", amount: 0, method: "cash", description: "" });

  const { data: members = [] } = useQuery({
    queryKey: ["members-simple"],
    queryFn: async () => (await supabase.from("members").select("id, full_name, member_code").eq("active", true).order("full_name")).data ?? [],
  });

  const { data: payments = [] } = useQuery({
    queryKey: ["payments", search],
    queryFn: async () => {
      let q = supabase.from("payments").select("*, members(full_name, member_code)").order("paid_at", { ascending: false }).limit(200);
      const { data } = await q;
      let rows = data ?? [];
      if (search) rows = rows.filter((p) => {
        const m = p.members as unknown as { full_name: string; member_code: string } | null;
        return (m?.full_name ?? "").toLowerCase().includes(search.toLowerCase())
          || (m?.member_code ?? "").toLowerCase().includes(search.toLowerCase())
          || (p.receipt_number ?? "").toLowerCase().includes(search.toLowerCase());
      });
      return rows;
    },
  });

  const create = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("payments").insert({
        member_id: form.member_id,
        amount: form.amount,
        method: form.method as "cash" | "card" | "transfer" | "other",
        description: form.description || null,
        paid_at: new Date().toISOString(),
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Payment recorded"); setOpen(false); setForm({ member_id: "", amount: 0, method: "cash", description: "" }); qc.invalidateQueries({ queryKey: ["payments"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const printReceipt = (p: typeof payments[number]) => {
    const m = p.members as unknown as { full_name: string; member_code: string } | null;
    generateReceipt({
      receipt_number: p.receipt_number, amount: Number(p.amount), method: p.method,
      paid_at: p.paid_at, description: p.description, member_name: m?.full_name ?? "—", member_code: m?.member_code ?? "—",
    });
  };

  return (
    <div>
      <PageHeader title="Payments" description="Record payments and print receipts" actions={
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button className="volt-glow"><Plus className="w-4 h-4 mr-1" /> New Payment</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Record Payment</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div><Label>Member</Label>
                <Select value={form.member_id} onValueChange={(v) => setForm({ ...form, member_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Choose member" /></SelectTrigger>
                  <SelectContent>{members.map((m) => <SelectItem key={m.id} value={m.id}>{m.full_name} ({m.member_code})</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Amount</Label><Input type="number" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: +e.target.value })} /></div>
                <div><Label>Method</Label>
                  <Select value={form.method} onValueChange={(v) => setForm({ ...form, method: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="cash">Cash</SelectItem>
                      <SelectItem value="card">Card</SelectItem>
                      <SelectItem value="transfer">Transfer</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div><Label>Description</Label><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            </div>
            <DialogFooter><Button className="volt-glow" onClick={() => create.mutate()} disabled={!form.member_id || !form.amount}>Save</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      } />
      <Card className="p-4 mb-4">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
          <Input className="pl-9" placeholder="Search member or receipt number…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </Card>
      <Card className="overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left"><tr><th className="p-3">Receipt #</th><th className="p-3">Member</th><th className="p-3">Amount</th><th className="p-3">Method</th><th className="p-3">Date</th><th></th></tr></thead>
          <tbody>
            {payments.map((p) => {
              const m = p.members as unknown as { full_name: string; member_code: string } | null;
              return (
                <tr key={p.id} className="border-t border-border hover:bg-muted/30">
                  <td className="p-3 font-mono text-xs">{p.receipt_number}</td>
                  <td className="p-3">{m?.full_name} <span className="text-xs text-muted-foreground">({m?.member_code})</span></td>
                  <td className="p-3 font-semibold text-primary">{currency(p.amount)}</td>
                  <td className="p-3 uppercase text-xs">{p.method}</td>
                  <td className="p-3 text-muted-foreground">{fmtDateTime(p.paid_at)}</td>
                  <td className="p-3 text-right"><Button size="sm" variant="ghost" onClick={() => printReceipt(p)}><Printer className="w-4 h-4" /></Button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}