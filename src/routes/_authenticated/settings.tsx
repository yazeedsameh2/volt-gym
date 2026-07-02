import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/page-header";
import { toast } from "sonner";
import { KeyRound, Shield, Database } from "lucide-react";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Settings — VOLT" }] }),
  component: Settings,
});

function scorePassword(pw: string): { ok: boolean; msg: string } {
  if (pw.length < 8) return { ok: false, msg: "At least 8 characters" };
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  if (classes < 3) return { ok: false, msg: "Use upper, lower, digits, symbols (3 of 4)" };
  return { ok: true, msg: "Strong" };
}

function Settings() {
  const { user } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [loading, setLoading] = useState(false);

  const change = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.email) return;
    if (next !== confirmPw) return toast.error("New passwords do not match");
    const strength = scorePassword(next);
    if (!strength.ok) return toast.error(strength.msg);
    setLoading(true);
    const { error: signInErr } = await supabase.auth.signInWithPassword({ email: user.email, password: current });
    if (signInErr) { setLoading(false); return toast.error("Current password is incorrect"); }
    const { error } = await supabase.auth.updateUser({ password: next });
    setLoading(false);
    if (error) return toast.error(error.message);
    toast.success("Password updated");
    setCurrent(""); setNext(""); setConfirmPw("");
  };

  return (
    <div>
      <PageHeader title="Settings" description="Owner account & system settings" />
      <div className="grid md:grid-cols-2 gap-6">
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
          <Card className="p-6 glass">
            <div className="flex items-center gap-2 mb-4">
              <KeyRound className="w-5 h-5 text-primary" />
              <div className="font-semibold">Change password</div>
            </div>
            <form onSubmit={change} className="space-y-3">
              <div>
                <Label>Owner email</Label>
                <Input value={user?.email ?? ""} disabled />
              </div>
              <div>
                <Label>Current password</Label>
                <Input type="password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
              </div>
              <div>
                <Label>New password</Label>
                <Input type="password" required value={next} onChange={(e) => setNext(e.target.value)} />
                {next && <div className={`text-xs mt-1 ${scorePassword(next).ok ? "text-emerald-400" : "text-amber-400"}`}>{scorePassword(next).msg}</div>}
              </div>
              <div>
                <Label>Confirm new password</Label>
                <Input type="password" required value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} />
              </div>
              <Button type="submit" disabled={loading} className="volt-glow">
                {loading ? "Updating…" : "Update password"}
              </Button>
            </form>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
          <Card className="p-6 glass">
            <div className="flex items-center gap-2 mb-4">
              <Shield className="w-5 h-5 text-primary" />
              <div className="font-semibold">System</div>
            </div>
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between"><dt className="text-muted-foreground">Account mode</dt><dd className="font-medium">Single-owner</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Public registration</dt><dd className="font-medium text-emerald-400">Disabled</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Leaked-password check</dt><dd className="font-medium text-emerald-400">Enabled</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">App version</dt><dd className="font-mono text-xs">VOLT 1.0</dd></div>
            </dl>
          </Card>

          <Card className="p-6 glass mt-6">
            <div className="flex items-center gap-2 mb-4">
              <Database className="w-5 h-5 text-primary" />
              <div className="font-semibold">Backup & restore (local install)</div>
            </div>
            <p className="text-sm text-muted-foreground mb-3">
              When running locally against your own Supabase instance, use the Supabase CLI:
            </p>
            <pre className="text-xs bg-muted/50 p-3 rounded-md overflow-x-auto"><code>{`# Full backup
supabase db dump -f backup.sql

# Restore
psql "$LOCAL_DB_URL" < backup.sql`}</code></pre>
            <p className="text-xs text-muted-foreground mt-3">
              The Lovable-hosted preview manages backups server-side; in-app database dumps require a local install.
            </p>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}