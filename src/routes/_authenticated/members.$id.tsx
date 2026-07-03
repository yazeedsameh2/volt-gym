import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/page-header";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription, DialogTrigger } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ArrowLeft, Download, Upload, Trash2, Zap, RefreshCw, Pencil } from "lucide-react";
import { toast } from "sonner";
import { fmtDate, fmtDateTime, currency, addDays, todayISO, getMembershipStatus, statusToneClass } from "@/lib/format";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { deleteMemberWithAssets, updateMemberProfile } from "@/lib/member-actions";

export const Route = createFileRoute("/_authenticated/members/$id")({
  head: () => ({ meta: [{ title: "Member — VOLT" }] }),
  component: MemberDetail,
});

function MemberDetail() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(false);

  const { data: member } = useQuery({
    queryKey: ["member", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("members").select("*, trainers(id, full_name)").eq("id", id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const { data: memberships = [] } = useQuery({
    queryKey: ["member-memberships", id],
    queryFn: async () => {
      const { data } = await supabase.from("memberships").select("*, membership_plans(name, duration_days)").eq("member_id", id).order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const { data: attendance = [] } = useQuery({
    queryKey: ["member-attendance", id],
    queryFn: async () => {
      const { data } = await supabase.from("attendance").select("*").eq("member_id", id).order("check_in", { ascending: false }).limit(50);
      return data ?? [];
    },
  });

  const { data: payments = [] } = useQuery({
    queryKey: ["member-payments", id],
    queryFn: async () => {
      const { data } = await supabase.from("payments").select("*").eq("member_id", id).order("paid_at", { ascending: false });
      return data ?? [];
    },
  });

  const { data: plans = [] } = useQuery({
    queryKey: ["plans-active"],
    queryFn: async () => {
      const { data } = await supabase.from("membership_plans").select("*").eq("active", true);
      return data ?? [];
    },
  });

  useEffect(() => {
    if (member && canvasRef.current) {
      QRCode.toCanvas(canvasRef.current, member.qr_token, { width: 200, color: { dark: "#E50914", light: "#0a0a0a" } });
    }
  }, [member]);

  const [edit, setEdit] = useState({
    full_name: "", phone: "", address: "", date_of_birth: "", gender: "",
    emergency_contact: "", notes: "",
  });
  const [deleteOpen, setDeleteOpen] = useState(false);
  useEffect(() => {
    if (member) setEdit({
      full_name: member.full_name,
      phone: member.phone ?? "",
      address: member.address ?? "",
      date_of_birth: member.date_of_birth ?? "",
      gender: member.gender ?? "",
      emergency_contact: (member as { emergency_contact?: string | null }).emergency_contact ?? "",
      notes: member.notes ?? "",
    });
  }, [member]);

  const save = useMutation({
    mutationFn: () => updateMemberProfile(id, edit),
    onSuccess: () => {
      toast.success("Member updated");
      setEditing(false);
      qc.invalidateQueries({ queryKey: ["member", id] });
      qc.invalidateQueries({ queryKey: ["members"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: () => deleteMemberWithAssets(id),
    onSuccess: () => {
      toast.success("Member deleted");
      qc.invalidateQueries({ queryKey: ["members"] });
      qc.invalidateQueries({ queryKey: ["memberships-latest"] });
      navigate({ to: "/members" });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const uploadPhoto = async (file: File) => {
    const path = `${id}/${Date.now()}-${file.name}`;
    const { error } = await supabase.storage.from("member-photos").upload(path, file, { upsert: true });
    if (error) return toast.error(error.message);
    const { data } = await supabase.storage.from("member-photos").createSignedUrl(path, 60 * 60 * 24 * 365);
    await supabase.from("members").update({ photo_url: data?.signedUrl }).eq("id", id);
    toast.success("Photo updated");
    qc.invalidateQueries({ queryKey: ["member", id] });
  };

  const [renewOpen, setRenewOpen] = useState(false);
  const [newMembership, setNewMembership] = useState({ plan_id: "", start_date: todayISO() });
  const renewPlan = plans.find((p) => p.id === newMembership.plan_id);

  const current = useMemo(() => memberships[0] ?? null, [memberships]);
  const currentInfo = getMembershipStatus(current?.end_date, current?.status);
  const currentPlan = current?.membership_plans as { name: string; duration_days: number } | null;
  const currentDur = currentPlan?.duration_days ?? 0;
  const currentPct = currentDur > 0 ? Math.max(0, Math.min(100, Math.round((currentInfo.daysLeft / currentDur) * 100))) : 0;
  const barColor = currentInfo.tone === "green" ? "bg-emerald-500" : currentInfo.tone === "orange" ? "bg-amber-500" : "bg-red-500";

  // If member has an active membership, the new one starts the day after it ends (never overwrite)
  const suggestedStart = current && !currentInfo.expired ? addDays(current.end_date, 1) : todayISO();
  useEffect(() => {
    if (renewOpen) setNewMembership((s) => ({ ...s, start_date: suggestedStart }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renewOpen]);
  const renewEnd = renewPlan ? addDays(newMembership.start_date, renewPlan.duration_days) : "";

  const addMembership = useMutation({
    mutationFn: async () => {
      const plan = plans.find((p) => p.id === newMembership.plan_id);
      if (!plan) throw new Error("Pick a plan");
      const end = addDays(newMembership.start_date, plan.duration_days);
      const { data: ms, error } = await supabase.from("memberships").insert({
        member_id: id, plan_id: plan.id, start_date: newMembership.start_date,
        end_date: end, status: "active", price_paid: plan.price, frozen_days: 0,
      }).select().single();
      if (error) throw error;
      await supabase.from("payments").insert({
        member_id: id, membership_id: ms.id, amount: plan.price, method: "cash",
        description: `${plan.name} membership renewal`, paid_at: new Date().toISOString(),
      });
    },
    onSuccess: () => {
      toast.success("Membership renewed");
      setRenewOpen(false);
      setNewMembership({ plan_id: "", start_date: todayISO() });
      qc.invalidateQueries({ queryKey: ["member-memberships", id] });
      qc.invalidateQueries({ queryKey: ["member-payments", id] });
      qc.invalidateQueries({ queryKey: ["memberships-latest"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const freeze = useMutation({
    mutationFn: async (m: { id: string; status: string; frozen_at: string | null }) => {
      if (m.status === "frozen") {
        const days = m.frozen_at ? Math.max(0, Math.floor((Date.now() - new Date(m.frozen_at).getTime()) / 86400000)) : 0;
        const { data: cur } = await supabase.from("memberships").select("end_date, frozen_days").eq("id", m.id).single();
        const newEnd = cur ? addDays(cur.end_date, days) : todayISO();
        await supabase.from("memberships").update({
          status: "active", frozen_at: null, end_date: newEnd,
          frozen_days: (cur?.frozen_days ?? 0) + days,
        }).eq("id", m.id);
      } else {
        await supabase.from("memberships").update({ status: "frozen", frozen_at: new Date().toISOString() }).eq("id", m.id);
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["member-memberships", id] }),
  });

  const [editStartOpen, setEditStartOpen] = useState(false);
  const [editStartDate, setEditStartDate] = useState<string>(todayISO());
  useEffect(() => {
    if (editStartOpen && current) setEditStartDate(current.start_date);
  }, [editStartOpen, current]);
  const editedEnd = current && currentPlan ? addDays(editStartDate, currentPlan.duration_days) : "";

  const updateStart = useMutation({
    mutationFn: async () => {
      if (!current || !currentPlan) throw new Error("No active membership");
      const end = addDays(editStartDate, currentPlan.duration_days);
      const { error } = await supabase.from("memberships")
        .update({ start_date: editStartDate, end_date: end })
        .eq("id", current.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Membership start date updated");
      setEditStartOpen(false);
      qc.invalidateQueries({ queryKey: ["member-memberships", id] });
      qc.invalidateQueries({ queryKey: ["memberships-latest"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const downloadQR = () => {
    if (!canvasRef.current) return;
    const link = document.createElement("a");
    link.download = `${member?.member_code}-qr.png`;
    link.href = canvasRef.current.toDataURL();
    link.click();
  };

  if (!member) return <div className="p-6">Loading…</div>;

  return (
    <div>
      <PageHeader
        title={member.full_name}
        description={member.member_code}
        actions={
          <>
            <Link to="/members"><Button variant="outline"><ArrowLeft className="w-4 h-4 mr-1" /> Back</Button></Link>
            <Button variant="outline" onClick={() => setEditing(!editing)}>{editing ? "Cancel" : "Edit"}</Button>
            <Button variant="destructive" onClick={() => setDeleteOpen(true)}>
              <Trash2 className="w-4 h-4 mr-1" /> Delete
            </Button>
          </>
        }
      />

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete member</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to permanently delete this member? This also removes their
              attendance records, payments, membership history and profile photo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={del.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={del.isPending}
              onClick={(e) => { e.preventDefault(); del.mutate(); }}
            >
              {del.isPending ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <div className="grid md:grid-cols-3 gap-6">
        <Card className="p-5">
          <div className="flex flex-col items-center">
            {member.photo_url ? (
              <img src={member.photo_url} alt="" className="w-32 h-32 rounded-full object-cover mb-3 border-4 border-primary/30" />
            ) : (
              <div className="w-32 h-32 rounded-full bg-muted flex items-center justify-center mb-3 text-3xl font-bold">
                {member.full_name.charAt(0)}
              </div>
            )}
            <input type="file" accept="image/*" ref={fileRef} className="hidden" onChange={(e) => e.target.files?.[0] && uploadPhoto(e.target.files[0])} />
            <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
              <Upload className="w-3 h-3 mr-1" /> Upload photo
            </Button>
            <div className="mt-4 text-center">
              <canvas ref={canvasRef} className="mx-auto rounded" />
              <Button size="sm" variant="ghost" onClick={downloadQR}><Download className="w-3 h-3 mr-1" /> Download QR</Button>
            </div>
          </div>
        </Card>
        <Card className="p-5 md:col-span-2">
          <div className="font-semibold mb-4">Profile</div>
          {editing ? (
            <div className="space-y-3">
              <div><Label>Full name *</Label><Input value={edit.full_name} onChange={(e) => setEdit({ ...edit, full_name: e.target.value })} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Phone</Label><Input value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></div>
                <div><Label>Date of Birth</Label><Input type="date" value={edit.date_of_birth} onChange={(e) => setEdit({ ...edit, date_of_birth: e.target.value })} /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Gender</Label>
                  <Select value={edit.gender} onValueChange={(v) => setEdit({ ...edit, gender: v })}>
                    <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="male">Male</SelectItem>
                      <SelectItem value="female">Female</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div><Label>Emergency Contact</Label><Input value={edit.emergency_contact} onChange={(e) => setEdit({ ...edit, emergency_contact: e.target.value })} placeholder="Name / phone" /></div>
              </div>
              <div><Label>Address</Label><Input value={edit.address} onChange={(e) => setEdit({ ...edit, address: e.target.value })} /></div>
              <div><Label>Notes</Label><Textarea value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></div>
              <div className="flex gap-2">
                <Button className="volt-glow" onClick={() => save.mutate()} disabled={save.isPending || !edit.full_name}>
                  {save.isPending ? "Saving…" : "Save changes"}
                </Button>
                <Button variant="outline" onClick={() => setEditing(false)} disabled={save.isPending}>Cancel</Button>
              </div>
            </div>
          ) : (
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-muted-foreground">Email</dt><dd>{member.email ?? "—"}</dd></div>
              <div><dt className="text-muted-foreground">Phone</dt><dd>{member.phone ?? "—"}</dd></div>
              <div><dt className="text-muted-foreground">Gender</dt><dd>{member.gender ?? "—"}</dd></div>
              <div><dt className="text-muted-foreground">DOB</dt><dd>{fmtDate(member.date_of_birth)}</dd></div>
              <div className="col-span-2"><dt className="text-muted-foreground">Emergency Contact</dt><dd>{(member as { emergency_contact?: string | null }).emergency_contact ?? "—"}</dd></div>
              <div className="col-span-2"><dt className="text-muted-foreground">Address</dt><dd>{member.address ?? "—"}</dd></div>
              <div className="col-span-2"><dt className="text-muted-foreground">Notes</dt><dd>{member.notes ?? "—"}</dd></div>
            </dl>
          )}
        </Card>
      </div>

      <Card className="p-5 mt-6 relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center">
              <Zap className="w-5 h-5 text-primary" />
            </div>
            <div>
              <div className="font-semibold text-lg">Current Membership</div>
              <div className="text-xs text-muted-foreground">Active plan status and expiration</div>
            </div>
          </div>
          <Dialog open={renewOpen} onOpenChange={setRenewOpen}>
            <DialogTrigger asChild>
              <Button size="lg" className="volt-glow text-base h-12 px-6">
                <RefreshCw className="w-5 h-5 mr-2" /> Renew Membership
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>Renew Membership</DialogTitle>
                <DialogDescription>The previous membership is preserved in history.</DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                <div>
                  <Label>Membership Plan *</Label>
                  <Select value={newMembership.plan_id} onValueChange={(v) => setNewMembership({ ...newMembership, plan_id: v })}>
                    <SelectTrigger><SelectValue placeholder="Choose a plan" /></SelectTrigger>
                    <SelectContent>
                      {plans.map((p) => <SelectItem key={p.id} value={p.id}>{p.name} — {currency(p.price)} ({p.duration_days}d)</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <Label>Duration</Label>
                    <div className="mt-1 h-9 flex items-center px-3 rounded-md border border-input bg-muted/40 text-sm">
                      {renewPlan ? `${renewPlan.duration_days} days` : "—"}
                    </div>
                  </div>
                  <div>
                    <Label>Start Date</Label>
                    <Input type="date" value={newMembership.start_date} onChange={(e) => setNewMembership({ ...newMembership, start_date: e.target.value })} />
                  </div>
                  <div>
                    <Label>Expires</Label>
                    <div className="mt-1 h-9 flex items-center px-3 rounded-md border border-input bg-muted/40 text-sm">
                      {renewEnd ? fmtDate(renewEnd) : "—"}
                    </div>
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button
                  className="volt-glow"
                  disabled={!newMembership.plan_id || addMembership.isPending}
                  onClick={() => addMembership.mutate()}
                >
                  {addMembership.isPending ? "Renewing…" : "Confirm Renewal"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        {current ? (
          <div className="grid md:grid-cols-5 gap-4">
            <div>
              <div className="text-xs text-muted-foreground">Plan</div>
              <div className="font-semibold text-lg">{currentPlan?.name ?? "—"}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Duration</div>
              <div className="font-semibold text-lg">{currentDur ? `${currentDur} days` : "—"}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground flex items-center gap-1">
                Start Date
                <button
                  type="button"
                  onClick={() => setEditStartOpen(true)}
                  className="text-primary/80 hover:text-primary inline-flex"
                  title="Edit start date"
                >
                  <Pencil className="w-3 h-3" />
                </button>
              </div>
              <div className="font-semibold text-lg">{fmtDate(current.start_date)}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Remaining</div>
              <div className="font-semibold text-lg">
                {currentInfo.expired ? "0 days" : `${currentInfo.daysLeft} days`}
              </div>
              <div className="mt-2 h-1.5 w-full rounded-full bg-muted overflow-hidden">
                <div className={`h-full ${barColor}`} style={{ width: `${currentInfo.expired ? 100 : currentPct}%` }} />
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Expires</div>
              <div className="font-semibold text-lg">{fmtDate(current.end_date)}</div>
              <Badge className={`mt-2 border ${statusToneClass[currentInfo.tone]}`} variant="outline">{currentInfo.label}</Badge>
            </div>
          </div>
        ) : (
          <div className="text-sm text-muted-foreground">No membership yet. Use "Renew Membership" to start one.</div>
        )}
      </Card>

      <Dialog open={editStartOpen} onOpenChange={setEditStartOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Membership Start Date</DialogTitle>
            <DialogDescription>
              End date is recalculated automatically from the plan duration. History is preserved.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label>Duration</Label>
              <div className="mt-1 h-9 flex items-center px-3 rounded-md border border-input bg-muted/40 text-sm">
                {currentDur ? `${currentDur} days` : "—"}
              </div>
            </div>
            <div>
              <Label>Start Date</Label>
              <Input type="date" value={editStartDate} onChange={(e) => setEditStartDate(e.target.value)} />
            </div>
            <div>
              <Label>New Expiry</Label>
              <div className="mt-1 h-9 flex items-center px-3 rounded-md border border-input bg-muted/40 text-sm">
                {editedEnd ? fmtDate(editedEnd) : "—"}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditStartOpen(false)} disabled={updateStart.isPending}>Cancel</Button>
            <Button className="volt-glow" disabled={!editStartDate || updateStart.isPending || !currentPlan} onClick={() => updateStart.mutate()}>
              {updateStart.isPending ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>


      <Card className="p-5 mt-6">
        <div className="font-semibold mb-4">Membership History</div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr><th className="p-2">Plan</th><th className="p-2">Start</th><th className="p-2">End</th><th className="p-2">Status</th><th className="p-2">Paid</th><th></th></tr>
            </thead>
            <tbody>
              {memberships.length === 0 && <tr><td colSpan={6} className="p-3 text-muted-foreground">No history yet</td></tr>}
              {memberships.map((m) => {
                const plan = m.membership_plans as unknown as { name: string } | null;
                const info = getMembershipStatus(m.end_date, m.status);
                return (
                  <tr key={m.id} className="border-t border-border">
                    <td className="p-2">{plan?.name ?? "—"}</td>
                    <td className="p-2">{fmtDate(m.start_date)}</td>
                    <td className="p-2">{fmtDate(m.end_date)}</td>
                    <td className="p-2"><Badge className={`border ${statusToneClass[info.tone]}`} variant="outline">{info.label}</Badge></td>
                    <td className="p-2">{currency(m.price_paid)}</td>
                    <td className="p-2 text-right">
                      <Button size="sm" variant="outline" onClick={() => freeze.mutate({ id: m.id, status: m.status, frozen_at: m.frozen_at })}>
                        {m.status === "frozen" ? "Unfreeze" : "Freeze"}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>


      <div className="grid md:grid-cols-2 gap-6 mt-6">
        <Card className="p-5">
          <div className="font-semibold mb-4">Attendance History</div>
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {attendance.length === 0 && <div className="text-muted-foreground text-sm">No check-ins yet</div>}
            {attendance.map((a) => (
              <div key={a.id} className="flex items-center justify-between text-sm py-2 border-b border-border">
                <span>{fmtDateTime(a.check_in)}</span>
                <Badge variant="outline">{a.method}</Badge>
              </div>
            ))}
          </div>
        </Card>
        <Card className="p-5">
          <div className="font-semibold mb-4">Payments</div>
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {payments.length === 0 && <div className="text-muted-foreground text-sm">No payments</div>}
            {payments.map((p) => (
              <div key={p.id} className="flex items-center justify-between text-sm py-2 border-b border-border">
                <div>
                  <div>{p.description ?? "Payment"}</div>
                  <div className="text-xs text-muted-foreground">{fmtDateTime(p.paid_at)} · {p.receipt_number}</div>
                </div>
                <div className="font-semibold text-primary">{currency(p.amount)}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
