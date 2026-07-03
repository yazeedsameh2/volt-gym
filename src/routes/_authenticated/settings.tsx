import { createFileRoute } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";
import { Shield, Database } from "lucide-react";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Settings — VOLT" }] }),
  component: Settings,
});

function Settings() {
  return (
    <div>
      <PageHeader title="Settings" description="System settings for this local install" />
      <div className="grid md:grid-cols-2 gap-6">
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
          <Card className="p-6 glass">
            <div className="flex items-center gap-2 mb-4">
              <Shield className="w-5 h-5 text-primary" />
              <div className="font-semibold">System</div>
            </div>
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Mode</dt>
                <dd className="font-medium">Single-computer offline ERP</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Authentication</dt>
                <dd className="font-medium text-emerald-400">Disabled</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">App version</dt>
                <dd className="font-mono text-xs">VOLT 1.0</dd>
              </div>
            </dl>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
          <Card className="p-6 glass">
            <div className="flex items-center gap-2 mb-4">
              <Database className="w-5 h-5 text-primary" />
              <div className="font-semibold">Backup & restore (local install)</div>
            </div>
            <p className="text-sm text-muted-foreground mb-3">
              When running locally against your own database, use the Supabase CLI:
            </p>
            <pre className="text-xs bg-muted/50 p-3 rounded-md overflow-x-auto"><code>{`# Full backup
supabase db dump -f backup.sql

# Restore
psql "$LOCAL_DB_URL" < backup.sql`}</code></pre>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
