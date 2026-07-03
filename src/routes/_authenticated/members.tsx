import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { PageHeader } from "@/components/page-header";
import { Plus, Search, Eye, Zap, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { addDays, fmtDate, getMembershipStatus, statusToneClass, todayISO } from "@/lib/format";
import { deleteMemberWithAssets, updateMemberProfile, type MemberEditInput } from "@/lib/member-actions";

export const Route = createFileRoute("/_authenticated/members")({
  head: () => ({ meta: [{ title: "Members — VOLT" }] }),
  component: MembersList,
});

type Plan = { id: string; name: string; duration_days: number; price: number; active: boolean };
type Membership = {
  id: string;
  member_id: string;
  plan_id: string;
  start_date: string;
  end_date: string;
  status: string;
  price_paid: number;
  membership_plans: { name: string; duration_days: number } | null;
};
type Member = {
  id: string;
  member_code: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  photo_url: string | null;
  active: boolean;
  created_at: string;
};

function MembersList() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "expiring" | "expired">("all");
  const [open, setOpen] = useState(false);

  const [form, setForm] = useState({
    full_name: "", email: "", phone: "", gender: "", date_of_birth: "", address: "", notes: "",
    plan_id: "", start_date: todayISO(),
  });

  const { data: plans = [] } = useQuery({
    queryKey: ["plans-active"],
    queryFn: async () => {
      const { data } = await supabase.from("membership_plans").select("*").eq("active", true).order("duration_days");
      return (data ?? []) as Plan[];
    },
  });

  const selectedPlan = plans.find((p) => p.id === form.plan_id);
  const computedEnd = selectedPlan ? addDays(form.start_date, selectedPlan.duration_days) : "";

  const { data: members = [], isLoading } = useQuery({
    queryKey: ["members", search],
    queryFn: async () => {
      let q = supabase.from("members").select("*").order("created_at", { ascending: false });
      if (search) q = q.or(`full_name.ilike.%${search}%,member_code.ilike.%${search}%,email.ilike.%${search}%,phone.ilike.%${search}%`);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as Member[];
    },
  });

  const { data: memberships = [] } = useQuery({
    queryKey: ["memberships-latest"],
    queryFn: async () => {
      const { data } = await supabase
        .from("memberships")
        .select("*, membership_plans(name, duration_days)")
        .order("end_date", { ascending: false });
      return (data ?? []) as Membership[];
    },
  });

  const latestByMember = useMemo(() => {
    const map = new Map<string, Membership>();
    for (const m of memberships) {
      if (!map.has(m.member_id)) map.set(m.member_id, m);
    }
    return map;
  }, [memberships]);

  const rows = useMemo(() => {
    return members.map((m) => {
      const latest = latestByMember.get(m.id);
      const info = getMembershipStatus(latest?.end_date, latest?.status);
      return { m, latest, info };
    }).filter(({ info }) => {
      if (filter === "active") return info.tone === "green";
      if (filter === "expiring") return info.tone === "orange" || (info.tone === "red" && !info.expired);
      if (filter === "expired") return info.expired;
      return true;
    });
  }, [members, latestByMember, filter]);

  const create = useMutation({
    mutationFn: async () => {
      if (!form.plan_id) throw new Error("Please select a membership plan");
      const plan = plans.find((p) => p.id === form.plan_id);
      if (!plan) throw new Error("Invalid plan");
      const end_date = addDays(form.start_date, plan.duration_days);
      const token = crypto.randomUUID();
      const { data: member, error } = await supabase.from("members").insert({
        full_name: form.full_name,
        email: form.email || null,
        phone: form.phone || null,
        gender: form.gender || null,
        date_of_birth: form.date_of_birth || null,
        address: form.address || null,
        notes: form.notes || null,
        qr_token: token,
        member_code: "",
        active: true,
      }).select().single();
      if (error) throw error;
      const { data: ms, error: msErr } = await supabase.from("memberships").insert({
        member_id: member.id,
        plan_id: plan.id,
        start_date: form.start_date,
        end_date,
        status: "active",
        price_paid: plan.price,
        frozen_days: 0,
      }).select().single();
      if (msErr) throw msErr;
      await supabase.from("payments").insert({
        member_id: member.id,
        membership_id: ms.id,
        amount: plan.price,
        method: "cash",
        description: `${plan.name} membership`,
        paid_at: new Date().toISOString(),
      });
    },
    onSuccess: () => {
      toast.success("Member created with active membership");
      setOpen(false);
      setForm({
        full_name: "", email: "", phone: "", gender: "", date_of_birth: "", address: "", notes: "",
        plan_id: "", start_date: todayISO(),
      });
      qc.invalidateQueries({ queryKey: ["members"] });
      qc.invalidateQueries({ queryKey: ["memberships-latest"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const canSubmit = !!form.full_name && !!form.plan_id && !create.isPending;

  // Edit member dialog state
  const [editRow, setEditRow] = useState<Member | null>(null);
  const [editForm, setEditForm] = useState<MemberEditInput>({
    full_name: "", phone: "", address: "", date_of_birth: "", gender: "",
    emergency_contact: "", notes: "",
  });
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const openEdit = (m: Member) => {
    setEditRow(m);
    setEditForm({
      full_name: m.full_name,
      phone: m.phone ?? "",
      address: (m as unknown as { address: string | null }).address ?? "",
      date_of_birth: (m as unknown as { date_of_birth: string | null }).date_of_birth ?? "",
      gender: (m as unknown as { gender: string | null }).gender ?? "",
      emergency_contact: (m as unknown as { emergency_contact: string | null }).emergency_contact ?? "",
      notes: (m as unknown as { notes: string | null }).notes ?? "",
    });
  };

  const editSave = useMutation({
    mutationFn: async () => {
      if (!editRow) throw new Error("No member selected");
      await updateMemberProfile(editRow.id, editForm);
    },
    onSuccess: () => {
      toast.success("Member updated");
      setEditRow(null);
      qc.invalidateQueries({ queryKey: ["members"] });
      qc.invalidateQueries({ queryKey: ["member"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const editUploadPhoto = async (file: File) => {
    if (!editRow) return;
    setUploadingPhoto(true);
    try {
      const path = `${editRow.id}/${Date.now()}-${file.name}`;
      const { error } = await supabase.storage.from("member-photos").upload(path, file, { upsert: true });
      if (error) throw error;
      const { data } = await supabase.storage.from("member-photos").createSignedUrl(path, 60 * 60 * 24 * 365);
      const { error: updErr } = await supabase.from("members").update({ photo_url: data?.signedUrl }).eq("id", editRow.id);
      if (updErr) throw updErr;
      toast.success("Photo updated");
      qc.invalidateQueries({ queryKey: ["members"] });
      qc.invalidateQueries({ queryKey: ["member", editRow.id] });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setUploadingPhoto(false);
    }
  };

  // Delete confirmation state
  const [deleteRow, setDeleteRow] = useState<Member | null>(null);
  const deleteMember = useMutation({
    mutationFn: async () => {
      if (!deleteRow) throw new Error("No member selected");
      await deleteMemberWithAssets(deleteRow.id);
    },
    onSuccess: () => {
      toast.success("Member deleted");
      setDeleteRow(null);
      qc.invalidateQueries({ queryKey: ["members"] });
      qc.invalidateQueries({ queryKey: ["memberships-latest"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div>
      <PageHeader
        title="Members"
        description="Manage all gym members"
        actions={
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button className="volt-glow"><Plus className="w-4 h-4 mr-1" /> New Member</Button>
            </DialogTrigger>
            <DialogContent className="max-w-xl">
              <DialogHeader>
                <DialogTitle>New Member</DialogTitle>
                <DialogDescription>A membership plan is required to register a member.</DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                <div><Label>Full Name *</Label><Input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Email</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
                  <div><Label>Phone</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Gender</Label>
                    <Select value={form.gender} onValueChange={(v) => setForm({ ...form, gender: v })}>
                      <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="male">Male</SelectItem>
                        <SelectItem value="female">Female</SelectItem>
                        <SelectItem value="other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div><Label>Date of Birth</Label><Input type="date" value={form.date_of_birth} onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })} /></div>
                </div>
                <div><Label>Address</Label><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
                <div><Label>Notes</Label><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>

                <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-3">
                  <div className="flex items-center gap-2 text-primary font-semibold text-sm">
                    <Zap className="w-4 h-4" /> Membership
                  </div>
                  <div>
                    <Label>Membership Plan *</Label>
                    <Select value={form.plan_id} onValueChange={(v) => setForm({ ...form, plan_id: v })}>
                      <SelectTrigger><SelectValue placeholder="Choose a plan" /></SelectTrigger>
                      <SelectContent>
                        {plans.length === 0 && <div className="p-2 text-sm text-muted-foreground">No active plans. Create one in Memberships.</div>}
                        {plans.map((p) => <SelectItem key={p.id} value={p.id}>{p.name} — {p.duration_days} days</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <Label>Duration</Label>
                      <div className="mt-1 h-9 flex items-center px-3 rounded-md border border-input bg-muted/40 text-sm">
                        {selectedPlan ? `${selectedPlan.duration_days} days` : "—"}
                      </div>
                    </div>
                    <div>
                      <Label>Start Date</Label>
                      <Input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
                    </div>
                    <div>
                      <Label>Expires</Label>
                      <div className="mt-1 h-9 flex items-center px-3 rounded-md border border-input bg-muted/40 text-sm">
                        {computedEnd ? fmtDate(computedEnd) : "—"}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button onClick={() => create.mutate()} disabled={!canSubmit} className="volt-glow">
                  {create.isPending ? "Saving…" : "Create Member"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        }
      />
      <Card className="p-4 mb-4">
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
            <Input className="pl-9" placeholder="Search name, code, email, phone…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Select value={filter} onValueChange={(v: typeof filter) => setFilter(v)}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All members</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="expiring">Expiring soon</SelectItem>
              <SelectItem value="expired">Expired</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </Card>
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="p-3">Photo</th>
                <th className="p-3">Full Name</th>
                <th className="p-3">Phone</th>
                <th className="p-3">Current Plan</th>
                <th className="p-3">Duration</th>
                <th className="p-3">Start</th>
                <th className="p-3">Remaining</th>
                <th className="p-3">Expires</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && <tr><td colSpan={10} className="p-6 text-center text-muted-foreground">Loading…</td></tr>}
              {!isLoading && rows.length === 0 && <tr><td colSpan={10} className="p-6 text-center text-muted-foreground">No members found</td></tr>}
              {rows.map(({ m, latest, info }) => {
                const planName = latest?.membership_plans?.name ?? "—";
                const dur = latest?.membership_plans?.duration_days ?? 0;
                const pct = dur > 0 ? Math.max(0, Math.min(100, Math.round((info.daysLeft / dur) * 100))) : 0;
                const barColor = info.tone === "green" ? "bg-emerald-500" : info.tone === "orange" ? "bg-amber-500" : "bg-red-500";
                return (
                  <tr key={m.id} className="border-t border-border hover:bg-muted/30">
                    <td className="p-3">
                      {m.photo_url ? (
                        <img src={m.photo_url} alt="" className="w-10 h-10 rounded-full object-cover border border-primary/30" />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center font-semibold">{m.full_name.charAt(0)}</div>
                      )}
                    </td>
                    <td className="p-3 font-medium">
                      <div>{m.full_name}</div>
                      <div className="text-xs text-muted-foreground font-mono">{m.member_code}</div>
                    </td>
                    <td className="p-3 text-muted-foreground">{m.phone ?? "—"}</td>
                    <td className="p-3">{planName}</td>
                    <td className="p-3 text-muted-foreground">{dur ? `${dur} days` : "—"}</td>
                    <td className="p-3 text-muted-foreground">{latest?.start_date ? fmtDate(latest.start_date) : "—"}</td>
                    <td className="p-3 min-w-[160px]">
                      <div className="text-xs mb-1">
                        {info.expired ? "0 days" : `${info.daysLeft} day${info.daysLeft === 1 ? "" : "s"} left`}
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                        <div className={`h-full ${barColor} transition-all`} style={{ width: `${info.expired ? 100 : pct}%` }} />
                      </div>
                    </td>
                    <td className="p-3 text-muted-foreground">{latest?.end_date ? fmtDate(latest.end_date) : "—"}</td>
                    <td className="p-3">
                      <Badge className={`border ${statusToneClass[info.tone]}`} variant="outline">{info.label}</Badge>
                    </td>
                    <td className="p-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Link to="/members/$id" params={{ id: m.id }}>
                          <Button size="sm" variant="ghost" title="View"><Eye className="w-4 h-4" /></Button>
                        </Link>
                        <Button size="sm" variant="ghost" title="Edit" onClick={() => openEdit(m)}>
                          <Pencil className="w-4 h-4" />
                        </Button>
                        <Button size="sm" variant="ghost" title="Delete" onClick={() => setDeleteRow(m)} className="text-destructive hover:text-destructive">
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Edit Member dialog */}
      <Dialog open={!!editRow} onOpenChange={(o) => !o && setEditRow(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Edit Member</DialogTitle>
            <DialogDescription>Update the member's personal details. Membership history is managed separately.</DialogDescription>
          </DialogHeader>
          {editRow && (
            <div className="space-y-3">
              <div className="flex items-center gap-4">
                {editRow.photo_url ? (
                  <img src={editRow.photo_url} alt="" className="w-16 h-16 rounded-full object-cover border border-primary/30" />
                ) : (
                  <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center font-bold text-xl">{editRow.full_name.charAt(0)}</div>
                )}
                <div>
                  <Label className="mb-1 block">Member Photo</Label>
                  <Input
                    type="file"
                    accept="image/*"
                    disabled={uploadingPhoto}
                    onChange={(e) => e.target.files?.[0] && editUploadPhoto(e.target.files[0])}
                  />
                </div>
              </div>
              <div><Label>Full Name *</Label><Input value={editForm.full_name} onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Phone</Label><Input value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} /></div>
                <div><Label>Date of Birth</Label><Input type="date" value={editForm.date_of_birth} onChange={(e) => setEditForm({ ...editForm, date_of_birth: e.target.value })} /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Gender</Label>
                  <Select value={editForm.gender} onValueChange={(v) => setEditForm({ ...editForm, gender: v })}>
                    <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="male">Male</SelectItem>
                      <SelectItem value="female">Female</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div><Label>Emergency Contact</Label><Input placeholder="Name / phone" value={editForm.emergency_contact} onChange={(e) => setEditForm({ ...editForm, emergency_contact: e.target.value })} /></div>
              </div>
              <div><Label>Address</Label><Input value={editForm.address} onChange={(e) => setEditForm({ ...editForm, address: e.target.value })} /></div>
              <div><Label>Notes</Label><Textarea value={editForm.notes} onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })} /></div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditRow(null)} disabled={editSave.isPending}>Cancel</Button>
            <Button
              className="volt-glow"
              disabled={!editForm.full_name || editSave.isPending}
              onClick={() => editSave.mutate()}
            >
              {editSave.isPending ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Member confirmation */}
      <AlertDialog open={!!deleteRow} onOpenChange={(o) => !o && setDeleteRow(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete member</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to permanently delete this member?
              {deleteRow ? ` (${deleteRow.full_name})` : ""} This will also remove their
              attendance records, payments, membership history and profile photo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMember.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteMember.isPending}
              onClick={(e) => { e.preventDefault(); deleteMember.mutate(); }}
            >
              {deleteMember.isPending ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
