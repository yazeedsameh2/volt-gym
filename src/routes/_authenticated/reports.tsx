import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/page-header";
import { exportPDF, exportExcel } from "@/lib/pdf-utils";
import { currency, fmtDate, fmtDateTime, todayISO } from "@/lib/format";
import { FileText, FileSpreadsheet } from "lucide-react";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => ({ meta: [{ title: "Reports — VOLT" }] }),
  component: Reports,
});

function Reports() {
  const [from, setFrom] = useState(new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
  const [to, setTo] = useState(todayISO());

  const { data } = useQuery({
    queryKey: ["report", from, to],
    queryFn: async () => {
      const start = new Date(from).toISOString();
      const end = new Date(new Date(to).getTime() + 86400000).toISOString();
      const [payments, attendance, memberships, sales] = await Promise.all([
        supabase.from("payments").select("*, members(full_name, member_code)").gte("paid_at", start).lte("paid_at", end),
        supabase.from("attendance").select("*, members(full_name, member_code)").gte("check_in", start).lte("check_in", end),
        supabase.from("memberships").select("*, members(full_name, member_code), membership_plans(name)").gte("created_at", start).lte("created_at", end),
        supabase.from("product_sales").select("*, products(name), members(full_name)").gte("sold_at", start).lte("sold_at", end),
      ]);
      return { payments: payments.data ?? [], attendance: attendance.data ?? [], memberships: memberships.data ?? [], sales: sales.data ?? [] };
    },
  });

  const totalRevenue = (data?.payments ?? []).reduce((s, p) => s + Number(p.amount), 0);
  const totalSales = (data?.sales ?? []).reduce((s, x) => s + Number(x.total), 0);

  const exp = (kind: "pdf" | "xlsx", name: string, cols: string[], rows: (string | number)[][], objs: Record<string, unknown>[]) => {
    if (kind === "pdf") exportPDF(name, cols, rows);
    else exportExcel(name, objs);
  };

  return (
    <div>
      <PageHeader title="Reports" description="Export PDF & Excel reports for any period" />
      <Card className="p-4 mb-6">
        <div className="flex flex-wrap gap-4 items-end">
          <div><Label>From</Label><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
          <div><Label>To</Label><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        </div>
      </Card>
      <div className="grid md:grid-cols-4 gap-4 mb-6">
        <Card className="p-4"><div className="text-xs text-muted-foreground uppercase">Revenue</div><div className="text-2xl font-bold">{currency(totalRevenue)}</div></Card>
        <Card className="p-4"><div className="text-xs text-muted-foreground uppercase">Check-ins</div><div className="text-2xl font-bold">{data?.attendance.length ?? 0}</div></Card>
        <Card className="p-4"><div className="text-xs text-muted-foreground uppercase">New Memberships</div><div className="text-2xl font-bold">{data?.memberships.length ?? 0}</div></Card>
        <Card className="p-4"><div className="text-xs text-muted-foreground uppercase">Product Sales</div><div className="text-2xl font-bold">{currency(totalSales)}</div></Card>
      </div>

      {[
        {
          title: "Payments Report",
          cols: ["Receipt", "Member", "Amount", "Method", "Date"],
          rows: (data?.payments ?? []).map((p) => {
            const m = p.members as unknown as { full_name: string; member_code: string } | null;
            return [p.receipt_number ?? "", `${m?.full_name} (${m?.member_code})`, Number(p.amount).toFixed(2), p.method, fmtDateTime(p.paid_at)];
          }),
          objs: (data?.payments ?? []).map((p) => {
            const m = p.members as unknown as { full_name: string; member_code: string } | null;
            return { Receipt: p.receipt_number, Member: m?.full_name, Code: m?.member_code, Amount: Number(p.amount), Method: p.method, Date: p.paid_at };
          }),
        },
        {
          title: "Attendance Report",
          cols: ["Member", "Code", "Method", "Check-in"],
          rows: (data?.attendance ?? []).map((a) => {
            const m = a.members as unknown as { full_name: string; member_code: string } | null;
            return [m?.full_name ?? "", m?.member_code ?? "", a.method, fmtDateTime(a.check_in)];
          }),
          objs: (data?.attendance ?? []).map((a) => {
            const m = a.members as unknown as { full_name: string; member_code: string } | null;
            return { Member: m?.full_name, Code: m?.member_code, Method: a.method, CheckIn: a.check_in };
          }),
        },
        {
          title: "Memberships Report",
          cols: ["Member", "Plan", "Start", "End", "Paid"],
          rows: (data?.memberships ?? []).map((m) => {
            const mem = m.members as unknown as { full_name: string; member_code: string } | null;
            const plan = m.membership_plans as unknown as { name: string } | null;
            return [`${mem?.full_name} (${mem?.member_code})`, plan?.name ?? "", fmtDate(m.start_date), fmtDate(m.end_date), Number(m.price_paid).toFixed(2)];
          }),
          objs: (data?.memberships ?? []).map((m) => {
            const mem = m.members as unknown as { full_name: string; member_code: string } | null;
            const plan = m.membership_plans as unknown as { name: string } | null;
            return { Member: mem?.full_name, Code: mem?.member_code, Plan: plan?.name, Start: m.start_date, End: m.end_date, Paid: Number(m.price_paid) };
          }),
        },
        {
          title: "Product Sales",
          cols: ["Product", "Member", "Qty", "Total", "When"],
          rows: (data?.sales ?? []).map((s) => {
            const p = s.products as unknown as { name: string } | null;
            const m = s.members as unknown as { full_name: string } | null;
            return [p?.name ?? "", m?.full_name ?? "Walk-in", s.quantity, Number(s.total).toFixed(2), fmtDateTime(s.sold_at)];
          }),
          objs: (data?.sales ?? []).map((s) => {
            const p = s.products as unknown as { name: string } | null;
            const m = s.members as unknown as { full_name: string } | null;
            return { Product: p?.name, Member: m?.full_name ?? "Walk-in", Qty: s.quantity, Total: Number(s.total), When: s.sold_at };
          }),
        },
      ].map((r) => (
        <Card key={r.title} className="p-5 mb-4">
          <div className="flex items-center justify-between mb-3">
            <div className="font-semibold">{r.title} <span className="text-sm text-muted-foreground">({r.rows.length})</span></div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => exp("pdf", r.title, r.cols, r.rows, r.objs)}><FileText className="w-4 h-4 mr-1" /> PDF</Button>
              <Button size="sm" variant="outline" onClick={() => exp("xlsx", r.title, r.cols, r.rows, r.objs)}><FileSpreadsheet className="w-4 h-4 mr-1" /> Excel</Button>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}