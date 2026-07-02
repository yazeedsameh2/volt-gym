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
import { currency, fmtDateTime } from "@/lib/format";
import { Plus, ShoppingCart, AlertTriangle } from "lucide-react";

export const Route = createFileRoute("/_authenticated/inventory")({
  head: () => ({ meta: [{ title: "Inventory — VOLT" }] }),
  component: Inventory,
});

function Inventory() {
  const qc = useQueryClient();
  const [pOpen, setPOpen] = useState(false);
  const [sOpen, setSOpen] = useState(false);
  const [prod, setProd] = useState({ name: "", category: "", sku: "", price: 0, cost: 0, stock: 0, low_stock_threshold: 5 });
  const [sale, setSale] = useState({ product_id: "", member_id: "", quantity: 1, method: "cash" });

  const { data: products = [] } = useQuery({
    queryKey: ["products"],
    queryFn: async () => (await supabase.from("products").select("*").order("name")).data ?? [],
  });

  const { data: sales = [] } = useQuery({
    queryKey: ["sales"],
    queryFn: async () => (await supabase.from("product_sales").select("*, products(name), members(full_name, member_code)").order("sold_at", { ascending: false }).limit(100)).data ?? [],
  });

  const { data: members = [] } = useQuery({
    queryKey: ["members-simple"],
    queryFn: async () => (await supabase.from("members").select("id, full_name, member_code").eq("active", true).order("full_name")).data ?? [],
  });

  const createProduct = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("products").insert({ ...prod, active: true });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Product added"); setPOpen(false); qc.invalidateQueries({ queryKey: ["products"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const createSale = useMutation({
    mutationFn: async () => {
      const p = products.find((x) => x.id === sale.product_id);
      if (!p) throw new Error("Pick a product");
      if (p.stock < sale.quantity) throw new Error("Not enough stock");
      const total = Number(p.price) * sale.quantity;
      const { error } = await supabase.from("product_sales").insert({
        product_id: p.id, member_id: sale.member_id || null,
        quantity: sale.quantity, unit_price: p.price, total,
        method: sale.method as "cash" | "card" | "transfer" | "other",
        sold_at: new Date().toISOString(),
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Sale recorded"); setSOpen(false); qc.invalidateQueries({ queryKey: ["sales"] }); qc.invalidateQueries({ queryKey: ["products"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div>
      <PageHeader title="Inventory" description="Products, stock levels and point-of-sale" actions={
        <>
          <Dialog open={pOpen} onOpenChange={setPOpen}>
            <DialogTrigger asChild><Button variant="outline"><Plus className="w-4 h-4 mr-1" /> Product</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>New Product</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div><Label>Name</Label><Input value={prod.name} onChange={(e) => setProd({ ...prod, name: e.target.value })} /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Category</Label><Input value={prod.category} onChange={(e) => setProd({ ...prod, category: e.target.value })} /></div>
                  <div><Label>SKU</Label><Input value={prod.sku} onChange={(e) => setProd({ ...prod, sku: e.target.value })} /></div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div><Label>Price</Label><Input type="number" step="0.01" value={prod.price} onChange={(e) => setProd({ ...prod, price: +e.target.value })} /></div>
                  <div><Label>Cost</Label><Input type="number" step="0.01" value={prod.cost} onChange={(e) => setProd({ ...prod, cost: +e.target.value })} /></div>
                  <div><Label>Stock</Label><Input type="number" value={prod.stock} onChange={(e) => setProd({ ...prod, stock: +e.target.value })} /></div>
                </div>
                <div><Label>Low stock threshold</Label><Input type="number" value={prod.low_stock_threshold} onChange={(e) => setProd({ ...prod, low_stock_threshold: +e.target.value })} /></div>
              </div>
              <DialogFooter><Button className="volt-glow" onClick={() => createProduct.mutate()} disabled={!prod.name}>Create</Button></DialogFooter>
            </DialogContent>
          </Dialog>
          <Dialog open={sOpen} onOpenChange={setSOpen}>
            <DialogTrigger asChild><Button className="volt-glow"><ShoppingCart className="w-4 h-4 mr-1" /> Sell</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>New Sale</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div><Label>Product</Label>
                  <Select value={sale.product_id} onValueChange={(v) => setSale({ ...sale, product_id: v })}>
                    <SelectTrigger><SelectValue placeholder="Choose" /></SelectTrigger>
                    <SelectContent>{products.filter((p) => p.active && p.stock > 0).map((p) => <SelectItem key={p.id} value={p.id}>{p.name} — {currency(p.price)} (stock: {p.stock})</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div><Label>Member (optional)</Label>
                  <Select value={sale.member_id} onValueChange={(v) => setSale({ ...sale, member_id: v })}>
                    <SelectTrigger><SelectValue placeholder="Walk-in" /></SelectTrigger>
                    <SelectContent>{members.map((m) => <SelectItem key={m.id} value={m.id}>{m.full_name}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Quantity</Label><Input type="number" min={1} value={sale.quantity} onChange={(e) => setSale({ ...sale, quantity: +e.target.value })} /></div>
                  <div><Label>Method</Label>
                    <Select value={sale.method} onValueChange={(v) => setSale({ ...sale, method: v })}>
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
              </div>
              <DialogFooter><Button className="volt-glow" onClick={() => createSale.mutate()} disabled={!sale.product_id}>Sell</Button></DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      } />
      <Tabs defaultValue="products">
        <TabsList><TabsTrigger value="products">Products</TabsTrigger><TabsTrigger value="sales">Sales</TabsTrigger></TabsList>
        <TabsContent value="products">
          <Card className="mt-4 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left"><tr><th className="p-3">Name</th><th className="p-3">SKU</th><th className="p-3">Category</th><th className="p-3">Price</th><th className="p-3">Stock</th><th className="p-3">Status</th></tr></thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.id} className="border-t border-border">
                    <td className="p-3 font-medium">{p.name}</td>
                    <td className="p-3 text-xs font-mono text-muted-foreground">{p.sku}</td>
                    <td className="p-3 text-muted-foreground">{p.category}</td>
                    <td className="p-3">{currency(p.price)}</td>
                    <td className="p-3">
                      <span className={p.stock <= (p.low_stock_threshold ?? 0) ? "text-primary font-bold" : ""}>{p.stock}</span>
                      {p.stock <= (p.low_stock_threshold ?? 0) && <AlertTriangle className="w-3 h-3 inline ml-1 text-primary" />}
                    </td>
                    <td className="p-3"><Badge variant={p.active ? "default" : "secondary"}>{p.active ? "Active" : "Inactive"}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </TabsContent>
        <TabsContent value="sales">
          <Card className="mt-4 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left"><tr><th className="p-3">When</th><th className="p-3">Product</th><th className="p-3">Member</th><th className="p-3">Qty</th><th className="p-3">Total</th></tr></thead>
              <tbody>
                {sales.map((s) => {
                  const p = s.products as unknown as { name: string } | null;
                  const m = s.members as unknown as { full_name: string } | null;
                  return (
                    <tr key={s.id} className="border-t border-border">
                      <td className="p-3 text-muted-foreground">{fmtDateTime(s.sold_at)}</td>
                      <td className="p-3">{p?.name}</td>
                      <td className="p-3">{m?.full_name ?? "Walk-in"}</td>
                      <td className="p-3">{s.quantity}</td>
                      <td className="p-3 font-semibold text-primary">{currency(s.total)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}