import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { currency, fmtDate } from "./format";

export function generateReceipt(payment: {
  receipt_number: string | null;
  amount: number;
  method: string;
  paid_at: string;
  description?: string | null;
  member_name: string;
  member_code: string;
}) {
  const doc = new jsPDF();
  doc.setFillColor(229, 9, 20);
  doc.rect(0, 0, 210, 30, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(22);
  doc.setFont("helvetica", "bold");
  doc.text("VOLT GYM", 14, 20);
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text("Payment Receipt", 170, 20);

  doc.setTextColor(0, 0, 0);
  doc.setFontSize(11);
  let y = 45;
  doc.text(`Receipt #: ${payment.receipt_number ?? "—"}`, 14, y);
  y += 7;
  doc.text(`Date: ${fmtDate(payment.paid_at)}`, 14, y);
  y += 7;
  doc.text(`Member: ${payment.member_name} (${payment.member_code})`, 14, y);
  y += 10;

  autoTable(doc, {
    startY: y,
    head: [["Description", "Method", "Amount"]],
    body: [[
      payment.description ?? "Membership Payment",
      payment.method.toUpperCase(),
      currency(payment.amount),
    ]],
    headStyles: { fillColor: [229, 9, 20] },
  });

  doc.setFontSize(9);
  doc.setTextColor(120, 120, 120);
  doc.text("Thank you for your payment. VOLT Gym Management ERP.", 14, 280);
  doc.save(`receipt-${payment.receipt_number ?? Date.now()}.pdf`);
}

export function exportPDF(title: string, columns: string[], rows: (string | number)[][]) {
  const doc = new jsPDF();
  doc.setFillColor(229, 9, 20);
  doc.rect(0, 0, 210, 20, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.text(`VOLT — ${title}`, 14, 13);
  autoTable(doc, {
    startY: 28,
    head: [columns],
    body: rows,
    headStyles: { fillColor: [229, 9, 20] },
  });
  doc.save(`${title.toLowerCase().replace(/\s+/g, "-")}.pdf`);
}

export function exportExcel(title: string, rows: Record<string, unknown>[]) {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, title.slice(0, 30));
  XLSX.writeFile(wb, `${title.toLowerCase().replace(/\s+/g, "-")}.xlsx`);
}