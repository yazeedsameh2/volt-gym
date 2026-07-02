export const currency = (n: number | string | null | undefined) => {
  const num = typeof n === "string" ? parseFloat(n) : (n ?? 0);
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(num);
};

export const fmtDate = (d: string | Date | null | undefined) => {
  if (!d) return "—";
  return new Date(d).toLocaleDateString();
};

export const fmtDateTime = (d: string | Date | null | undefined) => {
  if (!d) return "—";
  return new Date(d).toLocaleString();
};

export const daysBetween = (a: string | Date, b: string | Date) => {
  const ms = new Date(b).getTime() - new Date(a).getTime();
  return Math.ceil(ms / 86400000);
};

export const addDays = (d: string | Date, days: number) => {
  const nd = new Date(d);
  nd.setDate(nd.getDate() + days);
  return nd.toISOString().slice(0, 10);
};

export const todayISO = () => new Date().toISOString().slice(0, 10);

export type MembershipStatusTone = "green" | "orange" | "red" | "gray";

export interface MembershipStatusInfo {
  label: string;
  tone: MembershipStatusTone;
  daysLeft: number;
  expired: boolean;
}

export function getMembershipStatus(
  endDate: string | Date | null | undefined,
  status?: string | null,
): MembershipStatusInfo {
  if (!endDate) return { label: "No plan", tone: "gray", daysLeft: 0, expired: true };
  if (status === "frozen") return { label: "Frozen", tone: "gray", daysLeft: 0, expired: false };
  if (status === "cancelled") return { label: "Cancelled", tone: "gray", daysLeft: 0, expired: true };
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const end = new Date(endDate); end.setHours(0, 0, 0, 0);
  const daysLeft = Math.floor((end.getTime() - today.getTime()) / 86400000);
  if (daysLeft < 0) return { label: "Expired", tone: "red", daysLeft, expired: true };
  if (daysLeft === 0) return { label: "Expires today", tone: "red", daysLeft, expired: false };
  if (daysLeft === 1) return { label: "Expires tomorrow", tone: "red", daysLeft, expired: false };
  if (daysLeft <= 3) return { label: `Expires in ${daysLeft} days`, tone: "red", daysLeft, expired: false };
  if (daysLeft <= 7) return { label: `Expires in ${daysLeft} days`, tone: "orange", daysLeft, expired: false };
  return { label: `Active · ${daysLeft}d left`, tone: "green", daysLeft, expired: false };
}

export const statusToneClass: Record<MembershipStatusTone, string> = {
  green: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  orange: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  red: "bg-red-500/15 text-red-400 border-red-500/30",
  gray: "bg-muted text-muted-foreground border-border",
};