import { Link } from "react-router-dom";
import { Button, Card, DataTable, DemoBadge, ErrorState, LoadingState, PageHeader, StatusBadge } from "../../components/ui";
import { api } from "../../lib/api";
import { useAction, useGet } from "../../lib/query";
import { dateTime, grams, label } from "../../lib/format";
import { tr } from "../../lib/i18n";

export default function AdminProducts() {
  const q = useGet<any[]>("/api/admin/products");
  const set = useAction((v: { code: string; status: string }) => api.post(`/api/admin/products/${v.code}/status`, { status: v.status }),
    { success: (r: any) => `${r.code} ${r.status}` });
  return (
    <div>
      <PageHeader title="Products" subtitle="Publish or archive listings. Archived products disappear from the public showcase and passport." />
      <Card>
        {q.isLoading ? <LoadingState /> : q.error ? <ErrorState error={q.error} /> : (
          <DataTable rows={q.data ?? []} rowKey={(p) => p.code} columns={[
            { key: "title", header: "Product", render: (p) => <div><div className="font-medium">{p.title} <DemoBadge show={p.is_demo} text="Demo" /></div><div className="text-xs text-charcoal-500">{label(p.product_type)} · {p.quantity} unit(s)</div></div> },
            { key: "code", header: "Code", render: (p) => <Link to={`/p/${p.code}`} className="font-mono text-xs underline">{p.code}</Link> },
            { key: "maker_name", header: "Maker" },
            { key: "material_used_g", header: "Material", render: (p) => grams(p.material_used_g) },
            { key: "processing_code", header: "Processing", render: (p) => <span className="font-mono text-xs">{p.processing_code}</span> },
            { key: "status", header: "Status", render: (p) => <StatusBadge status={p.status} /> },
            { key: "created_at", header: "Created", render: (p) => dateTime(p.created_at) },
            { key: "actions", header: "", render: (p) => p.status === "published"
              ? <Button variant="secondary" className="!px-2 !py-1 text-xs" onClick={() => window.confirm(tr(`Archive ${p.title}?`)) && set.mutate({ code: p.code, status: "archived" })}>Archive</Button>
              : <Button className="!px-2 !py-1 text-xs" onClick={() => set.mutate({ code: p.code, status: "published" })}>Publish</Button> },
          ]} />
        )}
      </Card>
    </div>
  );
}
