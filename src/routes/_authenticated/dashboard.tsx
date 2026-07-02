import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/page-header";
import { Users, CreditCard, DollarSign, Package, TrendingUp, AlertTriangle, Bell, Activity, CalendarClock } from "lucide-react";
import { currency, fmtDate, fmtDateTime, getMembershipStatus, statusToneClass } from "@/lib/format";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid,
  LineChart, Line, PieChart, Pie, Cell, Legend,
} from "recharts";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — VOLT" }] }),
  component: Dashboard,
});

function StatCard({ icon: Icon, label, value, hint, tone = "primary", delay = 0 }: {
  icon: typeof Users; label: string; value: string; hint?: string;
  tone?: "primary" | "green" | "orange" | "red"; delay?: number;
}) {
  const toneCls = {
    primary: "bg-primary/10 text-primary",
    green: "bg-emerald-500/10 text-emerald-400",
    orange: "bg-amber-500/10 text-amber-400",
    red: "bg-red-500/10 text-red-400",
  }[tone];
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay }}
      whileHover={{ y: -3 }}
    >
      <Card className="p-5 glass">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-xs uppercase tracking-wider text-muted-foreground">{label}</div>
            <div className="text-3xl font-bold mt-1">{value}</div>
            {hint && <div className="text-xs text-muted-foreground mt-1">{hint}</div>}
          </div>
          <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${toneCls}`}>
            <Icon className="w-5 h-5" />
          </div>
        </div>
      </Card>
    </motion.div>
  );
}

function Dashboard() {
  const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
  const startOfMonth = new Date(startOfToday.getFullYear(), startOfToday.getMonth(), 1);
  const in7 = new Date(startOfToday); in7.setDate(in7.getDate() + 7);
  const todayISO = startOfToday.toISOString().slice(0, 10);
  const in7ISO = in7.toISOString().slice(0, 10);

  const { data: stats } = useQuery({
    queryKey: ["dashboard-stats"],
    queryFn: async () => {
      const [members, activeMembers, todayAtt, payments30, todayPayments, monthPayments, products, expiring, expired] = await Promise.all([
        supabase.from("members").select("id", { count: "exact", head: true }),
        supabase.from("members").select("id", { count: "exact", head: true }).eq("active", true),
        supabase.from("attendance").select("id", { count: "exact", head: true }).gte("check_in", startOfToday.toISOString()),
        supabase.from("payments").select("amount, paid_at").gte("paid_at", new Date(Date.now() - 30 * 86400000).toISOString()),
        supabase.from("payments").select("amount").gte("paid_at", startOfToday.toISOString()),
        supabase.from("payments").select("amount").gte("paid_at", startOfMonth.toISOString()),
        supabase.from("products").select("id, stock, low_stock_threshold"),
        supabase.from("memberships").select("id", { count: "exact", head: true }).eq("status", "active").lte("end_date", in7ISO).gte("end_date", todayISO),
        supabase.from("memberships").select("id", { count: "exact", head: true }).eq("status", "active").lt("end_date", todayISO),
      ]);
      const revenueToday = (todayPayments.data ?? []).reduce((s, p) => s + Number(p.amount), 0);
      const revenueMonth = (monthPayments.data ?? []).reduce((s, p) => s + Number(p.amount), 0);
      const lowStock = (products.data ?? []).filter((p) => p.stock <= (p.low_stock_threshold ?? 0)).length;
      return {
        members: members.count ?? 0,
        activeMembers: activeMembers.count ?? 0,
        today: todayAtt.count ?? 0,
        revenueToday, revenueMonth,
        expiring: expiring.count ?? 0,
        expired: expired.count ?? 0,
        lowStock,
        payments: payments30.data ?? [],
      };
    },
  });

  const { data: weekly } = useQuery({
    queryKey: ["weekly-attendance"],
    queryFn: async () => {
      const since = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);
      const { data } = await supabase.from("attendance").select("check_in").gte("check_in", since);
      const buckets: Record<string, number> = {};
      for (let i = 6; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
        buckets[d] = 0;
      }
      (data ?? []).forEach((a) => {
        const k = new Date(a.check_in).toISOString().slice(0, 10);
        if (k in buckets) buckets[k]++;
      });
      return Object.entries(buckets).map(([date, count]) => ({ date: date.slice(5), count }));
    },
  });

  const revenueSeries = (stats?.payments ?? []).reduce<Record<string, number>>((acc, p) => {
    const k = new Date(p.paid_at).toISOString().slice(0, 10);
    acc[k] = (acc[k] ?? 0) + Number(p.amount);
    return acc;
  }, {});
  const revenueData = Object.entries(revenueSeries).sort().slice(-30)
    .map(([date, amount]) => ({ date: date.slice(5), amount }));

  const { data: planDist } = useQuery({
    queryKey: ["plan-dist"],
    queryFn: async () => {
      const { data } = await supabase.from("memberships").select("plan_id, membership_plans(name)").eq("status", "active");
      const map: Record<string, number> = {};
      (data ?? []).forEach((m) => {
        const name = (m.membership_plans as unknown as { name: string } | null)?.name ?? "Unknown";
        map[name] = (map[name] ?? 0) + 1;
      });
      return Object.entries(map).map(([name, value]) => ({ name, value }));
    },
  });

  const COLORS = ["oklch(0.62 0.24 25)", "oklch(0.75 0.15 45)", "oklch(0.55 0.18 15)", "oklch(0.7 0.1 30)", "oklch(0.45 0.15 20)"];

  const { data: expiringSoon = [] } = useQuery({
    queryKey: ["dashboard-expiring"],
    queryFn: async () => (await supabase.from("memberships")
      .select("id, end_date, status, members(id, full_name, member_code), membership_plans(name)")
      .eq("status", "active").lte("end_date", in7ISO).order("end_date").limit(10)).data ?? [],
  });

  const { data: recentPayments = [] } = useQuery({
    queryKey: ["dashboard-recent-payments"],
    queryFn: async () => (await supabase.from("payments")
      .select("id, amount, paid_at, receipt_number, members(full_name)")
      .order("paid_at", { ascending: false }).limit(6)).data ?? [],
  });

  const { data: recentAttendance = [] } = useQuery({
    queryKey: ["dashboard-recent-attendance"],
    queryFn: async () => (await supabase.from("attendance")
      .select("id, check_in, members(full_name, member_code)")
      .order("check_in", { ascending: false }).limit(6)).data ?? [],
  });

  const { data: recentNotifications = [] } = useQuery({
    queryKey: ["dashboard-recent-notifications"],
    queryFn: async () => (await supabase.from("notifications")
      .select("id, title, message, type, created_at, read")
      .order("created_at", { ascending: false }).limit(6)).data ?? [],
  });

  return (
    <div>
      <PageHeader title="Dashboard" description="Overview of your gym operations" />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
        <StatCard icon={TrendingUp} label="Today Check-ins" value={String(stats?.today ?? 0)} delay={0} />
        <StatCard icon={DollarSign} label="Today Revenue" value={currency(stats?.revenueToday ?? 0)} delay={0.03} tone="green" />
        <StatCard icon={DollarSign} label="Monthly Revenue" value={currency(stats?.revenueMonth ?? 0)} delay={0.06} tone="green" />
        <StatCard icon={Users} label="Total Members" value={String(stats?.members ?? 0)} delay={0.09} />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <StatCard icon={CreditCard} label="Active Members" value={String(stats?.activeMembers ?? 0)} delay={0.12} />
        <StatCard icon={AlertTriangle} label="Expiring ≤ 7d" value={String(stats?.expiring ?? 0)} delay={0.15} tone="orange" />
        <StatCard icon={AlertTriangle} label="Expired" value={String(stats?.expired ?? 0)} delay={0.18} tone="red" />
        <StatCard icon={Package} label="Low Stock" value={String(stats?.lowStock ?? 0)} hint="Below threshold" delay={0.21} />
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <Card className="p-5">
          <div className="font-semibold mb-4 flex items-center gap-2"><Activity className="w-4 h-4 text-primary" /> Weekly Check-ins</div>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={weekly ?? []}>
              <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.28 0.02 20)" />
              <XAxis dataKey="date" stroke="oklch(0.7 0.02 20)" />
              <YAxis stroke="oklch(0.7 0.02 20)" allowDecimals={false} />
              <Tooltip contentStyle={{ background: "oklch(0.19 0.015 20)", border: "1px solid oklch(0.28 0.02 20)" }} />
              <Bar dataKey="count" fill="oklch(0.62 0.24 25)" radius={[6, 6, 0, 0]} animationDuration={600} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
        <Card className="p-5">
          <div className="font-semibold mb-4 flex items-center gap-2"><TrendingUp className="w-4 h-4 text-primary" /> Revenue (30 days)</div>
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={revenueData}>
              <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.28 0.02 20)" />
              <XAxis dataKey="date" stroke="oklch(0.7 0.02 20)" />
              <YAxis stroke="oklch(0.7 0.02 20)" />
              <Tooltip contentStyle={{ background: "oklch(0.19 0.015 20)", border: "1px solid oklch(0.28 0.02 20)" }} />
              <Line type="monotone" dataKey="amount" stroke="oklch(0.62 0.24 25)" strokeWidth={2.5} dot={false} animationDuration={700} />
            </LineChart>
          </ResponsiveContainer>
        </Card>
      </div>

      <Card className="p-5 mt-6">
        <div className="font-semibold mb-4">Active plans distribution</div>
        <ResponsiveContainer width="100%" height={280}>
          <PieChart>
            <Pie data={planDist ?? []} dataKey="value" nameKey="name" outerRadius={100} label>
              {(planDist ?? []).map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
            </Pie>
            <Legend />
            <Tooltip contentStyle={{ background: "oklch(0.19 0.015 20)", border: "1px solid oklch(0.28 0.02 20)" }} />
          </PieChart>
        </ResponsiveContainer>
      </Card>

      <div className="grid md:grid-cols-3 gap-6 mt-6">
        <Card className="p-5">
          <div className="font-semibold mb-3 flex items-center gap-2"><CalendarClock className="w-4 h-4 text-amber-400" /> Expiring soon</div>
          {expiringSoon.length === 0 && <div className="text-sm text-muted-foreground">Nothing expiring in the next 7 days.</div>}
          <ul className="space-y-2">
            {expiringSoon.map((m) => {
              const info = getMembershipStatus(m.end_date, m.status);
              const mem = m.members as unknown as { id: string; full_name: string; member_code: string } | null;
              return (
                <li key={m.id} className="flex items-center justify-between text-sm">
                  <Link to="/members/$id" params={{ id: mem?.id ?? "" }} className="hover:text-primary">
                    <div className="font-medium">{mem?.full_name}</div>
                    <div className="text-xs text-muted-foreground">{mem?.member_code} · ends {fmtDate(m.end_date)}</div>
                  </Link>
                  <Badge className={`border ${statusToneClass[info.tone]}`} variant="outline">{info.label}</Badge>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card className="p-5">
          <div className="font-semibold mb-3 flex items-center gap-2"><DollarSign className="w-4 h-4 text-emerald-400" /> Recent payments</div>
          {recentPayments.length === 0 && <div className="text-sm text-muted-foreground">No recent payments.</div>}
          <ul className="space-y-2 text-sm">
            {recentPayments.map((p) => {
              const m = p.members as unknown as { full_name: string } | null;
              return (
                <li key={p.id} className="flex items-center justify-between">
                  <div>
                    <div className="font-medium">{m?.full_name ?? "—"}</div>
                    <div className="text-xs text-muted-foreground">{p.receipt_number} · {fmtDateTime(p.paid_at)}</div>
                  </div>
                  <div className="font-semibold text-emerald-400">{currency(p.amount)}</div>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card className="p-5">
          <div className="font-semibold mb-3 flex items-center gap-2"><Bell className="w-4 h-4 text-primary" /> Recent notifications</div>
          {recentNotifications.length === 0 && <div className="text-sm text-muted-foreground">No notifications.</div>}
          <ul className="space-y-2 text-sm">
            {recentNotifications.map((n) => (
              <li key={n.id}>
                <div className="flex items-center gap-2 font-medium">{n.title} {!n.read && <Badge variant="default" className="text-[10px] py-0">new</Badge>}</div>
                <div className="text-xs text-muted-foreground line-clamp-1">{n.message}</div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card className="p-5 mt-6">
        <div className="font-semibold mb-3 flex items-center gap-2"><Activity className="w-4 h-4 text-primary" /> Recent check-ins</div>
        {recentAttendance.length === 0 && <div className="text-sm text-muted-foreground">No check-ins yet.</div>}
        <ul className="grid md:grid-cols-2 gap-2 text-sm">
          {recentAttendance.map((a) => {
            const mem = a.members as unknown as { full_name: string; member_code: string } | null;
            return (
              <li key={a.id} className="flex items-center justify-between border-b border-border py-1.5">
                <div>
                  <div className="font-medium">{mem?.full_name}</div>
                  <div className="text-xs text-muted-foreground">{mem?.member_code}</div>
                </div>
                <div className="text-xs text-muted-foreground">{fmtDateTime(a.check_in)}</div>
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}