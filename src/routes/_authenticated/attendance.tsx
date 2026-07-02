import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/page-header";
import { toast } from "sonner";
import { fmtDateTime } from "@/lib/format";
import { CheckCircle2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/attendance")({
  head: () => ({ meta: [{ title: "Attendance — VOLT" }] }),
  component: Attendance,
});

function Attendance() {
  const qc = useQueryClient();
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const [scanning, setScanning] = useState(false);
  const [manual, setManual] = useState("");

  const { data: recent = [] } = useQuery({
    queryKey: ["attendance-recent"],
    queryFn: async () => {
      const { data } = await supabase.from("attendance").select("*, members(full_name, member_code)").order("check_in", { ascending: false }).limit(30);
      return data ?? [];
    },
    refetchInterval: 5000,
  });

  const checkIn = async (token: string, method: "qr" | "manual") => {
    const { data: m, error } = await supabase.from("members").select("id, full_name, member_code, active").eq("qr_token", token).maybeSingle();
    if (error) return toast.error(error.message);
    if (!m) {
      // try by code
      const { data: byCode } = await supabase.from("members").select("id, full_name, member_code, active").eq("member_code", token.toUpperCase()).maybeSingle();
      if (!byCode) return toast.error("Member not found");
      return recordAttendance(byCode, method);
    }
    return recordAttendance(m, method);
  };

  const recordAttendance = async (m: { id: string; full_name: string; member_code: string; active: boolean }, method: "qr" | "manual") => {
    if (!m.active) return toast.error(`${m.full_name} is inactive`);
    const { error } = await supabase.from("attendance").insert({
      member_id: m.id, method, check_in: new Date().toISOString(),
    });
    if (error) return toast.error(error.message);
    toast.success(`✓ ${m.full_name} (${m.member_code})`);
    qc.invalidateQueries({ queryKey: ["attendance-recent"] });
  };

  const startScan = async () => {
    setScanning(true);
    setTimeout(async () => {
      try {
        const el = document.getElementById("qr-reader");
        if (!el) return;
        const scanner = new Html5Qrcode("qr-reader");
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: 250 },
          (decoded) => { checkIn(decoded, "qr"); },
          () => {},
        );
      } catch (e) {
        toast.error((e as Error).message);
        setScanning(false);
      }
    }, 100);
  };

  const stopScan = async () => {
    if (scannerRef.current) {
      try { await scannerRef.current.stop(); await scannerRef.current.clear(); } catch { /* noop */ }
      scannerRef.current = null;
    }
    setScanning(false);
  };

  useEffect(() => () => { stopScan(); }, []);

  return (
    <div>
      <PageHeader title="QR Attendance" description="Scan member QR codes or enter code manually" />
      <div className="grid md:grid-cols-2 gap-6">
        <Card className="p-5">
          <div className="font-semibold mb-3">Scanner</div>
          {scanning ? (
            <>
              <div id="qr-reader" className="w-full rounded overflow-hidden" />
              <Button variant="outline" className="mt-3" onClick={stopScan}>Stop</Button>
            </>
          ) : (
            <Button onClick={startScan} className="volt-glow">Start Scanner</Button>
          )}
          <div className="mt-6">
            <div className="text-sm text-muted-foreground mb-2">Or enter member code / QR token</div>
            <form onSubmit={(e) => { e.preventDefault(); if (manual) { checkIn(manual, "manual"); setManual(""); } }} className="flex gap-2">
              <Input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="VOLT-1001" />
              <Button type="submit" className="volt-glow">Check in</Button>
            </form>
          </div>
        </Card>
        <Card className="p-5">
          <div className="font-semibold mb-3">Recent Check-ins</div>
          <div className="space-y-2 max-h-[520px] overflow-y-auto">
            {recent.length === 0 && <div className="text-muted-foreground text-sm">No check-ins yet</div>}
            {recent.map((a) => {
              const mem = a.members as unknown as { full_name: string; member_code: string } | null;
              return (
                <div key={a.id} className="flex items-center justify-between py-2 border-b border-border">
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="w-5 h-5 text-primary" />
                    <div>
                      <div className="font-medium">{mem?.full_name}</div>
                      <div className="text-xs text-muted-foreground">{mem?.member_code} · {fmtDateTime(a.check_in)}</div>
                    </div>
                  </div>
                  <Badge variant="outline">{a.method}</Badge>
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}