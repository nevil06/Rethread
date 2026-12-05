import { Card, DataTable, DemoBadge, ErrorState, Grid, LoadingState, PageHeader, StatCard, StatusBadge } from "../../components/ui";
import { useGet } from "../../lib/query";
import { dateTime, rupees } from "../../lib/format";

export default function AdminOrders() {
  const q = useGet<any[]>("/api/admin/orders");
  if (q.isLoading) return <LoadingState />;
  if (q.error) return <ErrorState error={q.error} />;
  const orders = q.data ?? [];
  const live = orders.filter((o) => o.status !== "cancelled");
  const revenue = live.filter((o) => o.payment_status === "paid").reduce((n, o) => n + o.total_inr, 0);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Admin" title="Marketplace orders" subtitle="Every order placed in the public shop. Refreshes automatically." />
      <Grid cols={4}>
        <StatCard label="Orders" value={live.length} />
        <StatCard label="Paid online" value={rupees(revenue)} tone="green" />
        <StatCard label="Awaiting shipment" value={live.filter((o) => o.status === "placed").length} tone="orange" />
        <StatCard label="Shipped / delivered" value={`${live.filter((o) => o.status === "shipped").length} / ${live.filter((o) => o.status === "delivered").length}`} />
      </Grid>
      <Card>
        <DataTable rows={orders} rowKey={(o) => o.code} empty="No orders yet. Place one from the shop to see it appear here." columns={[
          { key: "code", header: "Order", render: (o) => <div><span className="font-mono text-xs">{o.code}</span> <DemoBadge show={o.is_demo} text="Demo" /><div className="text-xs text-charcoal-500">{dateTime(o.created_at)}</div></div> },
          { key: "buyer", header: "Buyer", render: (o) => <div>{o.buyer_name}<div className="text-xs text-charcoal-500">{o.city} {o.pincode}</div></div> },
          { key: "items", header: "Items", render: (o) => <ul className="text-xs">{o.items.map((i: any) => <li key={i.title}>{i.quantity} × {i.title} <span className="text-charcoal-400">· {i.maker}{i.delivered ? " · delivered" : i.shipped ? " · shipped" : ""}</span></li>)}</ul> },
          { key: "total_inr", header: "Total", render: (o) => <span className="font-semibold tabular-nums">{rupees(o.total_inr)}</span> },
          { key: "payment", header: "Payment", render: (o) => <div><StatusBadge status={o.payment_status === "paid" ? "paid" : o.payment_method === "cod" ? "cash_on_delivery" : "payment_pending"} />
            {o.razorpay_payment_id && <div translate="no" className="mt-1 font-mono text-[11px] text-charcoal-500">Razorpay {o.razorpay_payment_id}</div>}</div> },
          { key: "status", header: "Status", render: (o) => <StatusBadge status={o.status} /> },
        ]} />
      </Card>
    </div>
  );
}
