import { Button, Card, DataTable, DemoBadge, ErrorState, LoadingState, PageHeader, StatusBadge } from "../../components/ui";
import { api } from "../../lib/api";
import { useAction, useGet } from "../../lib/query";
import { dateTime, label } from "../../lib/format";
import { tr } from "../../lib/i18n";

export default function AdminNgos() {
  const q = useGet<any[]>("/api/admin/organisations");
  const review = useAction((v: { id: string; decision: string; note?: string }) =>
    api.post(`/api/admin/organisations/${v.id}/review`, { decision: v.decision, note: v.note }),
  { success: (r: any) => `${r.name}: ${label(r.approval_status)}` });
  const act = (id: string, decision: string) => {
    const note = window.prompt(`Optional note for this decision (${decision}):`);
    if (note === null) return; // Cancel aborts every decision, including approve
    review.mutate({ id, decision, note: note || undefined });
  };
  return (
    <div>
      <PageHeader title="NGO applications" subtitle="Unapproved organisations cannot receive collection batches or record hub and processing work." />
      <Card>
        {q.isLoading ? <LoadingState /> : q.error ? <ErrorState error={q.error} /> : (
          <DataTable rows={q.data ?? []} rowKey={(o) => o.id} columns={[
            { key: "name", header: "Organisation", render: (o) => <div><div className="font-medium">{o.name} <DemoBadge show={o.is_demo} text="Demo" /></div><div className="text-xs text-charcoal-500">{label(o.category)} · {o.operating_area}</div></div> },
            { key: "contact_person", header: "Contact", render: (o) => <div>{o.contact_person}<div className="text-xs text-charcoal-500">{o.phone ?? ""} {o.email ?? ""}</div></div> },
            { key: "capacity", header: "Capacity", render: (o) => `${o.collection_capacity_kg} kg/wk · ${o.collectors_count} collectors` },
            { key: "counts", header: "On platform", render: (o) => `${o.members} members · ${o.hubs} hubs · ${o.collectors} collectors` },
            { key: "hub_details", header: "Hub details", render: (o) => <span className="text-xs">{o.hub_details ?? "—"}</span> },
            { key: "approval_status", header: "Status", render: (o) => <div><StatusBadge status={o.approval_status} />{o.reviewed_at && <div className="text-xs text-charcoal-500">{dateTime(o.reviewed_at)}</div>}</div> },
            { key: "actions", header: "", render: (o) => (
              <div className="flex flex-wrap gap-1">
                {o.approval_status !== "approved" && <Button className="!px-2 !py-1 text-xs" onClick={() => act(o.id, "approve")}>Approve</Button>}
                {o.approval_status === "pending" && <Button variant="secondary" className="!px-2 !py-1 text-xs" onClick={() => act(o.id, "reject")}>Reject</Button>}
                {o.approval_status === "approved" && <Button variant="danger" className="!px-2 !py-1 text-xs" onClick={() => window.confirm(tr(`Suspend ${o.name}?`)) && act(o.id, "suspend")}>Suspend</Button>}
              </div>) },
          ]} />
        )}
      </Card>
    </div>
  );
}
