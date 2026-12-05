import { Button, Card, EmptyState, ErrorState, Grid, LoadingState, PageHeader, StatCard, StatusBadge } from "../../components/ui";
import { api } from "../../lib/api";
import { useAction, useGet } from "../../lib/query";
import { dateTime, rupees } from "../../lib/format";

export default function Sales() {
  const q = useGet<any[]>("/api/maker/sales");
  const ship = useAction((code: string) => api.post(`/api/maker/sales/${code}/ship`), { success: "Marked as shipped" });
  const deliver = useAction((code: string) => api.post(`/api/maker/sales/${code}/deliver`), { success: "Marked as delivered" });
  if (q.isLoading) return <LoadingState />;
  if (q.error) return <ErrorState error={q.error} />;
  const orders = q.data ?? [];
  const paidOrCod = orders.filter((o) => o.status !== "awaiting_payment");
  return (
    <div className="space-y-6">
      <PageHeader title="Sales" subtitle="Marketplace orders for your products. You ship them, so you see the buyer's delivery address." />
      <Grid cols={3}>
        <StatCard label="Orders" value={paidOrCod.length} />
        <StatCard label="To ship" value={paidOrCod.filter((o) => !o.shipped).length} tone="orange" />
        <StatCard label="Sales value" value={rupees(paidOrCod.reduce((n, o) => n + o.amount_inr, 0))} tone="green" />
      </Grid>
      {!orders.length ? <EmptyState title="No orders yet">Products with a price appear in the public shop. Orders for them land here.</EmptyState> : (
        <div className="space-y-4">
          {orders.map((o) => (
            <Card key={o.order_code}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold">{o.order_code}</span>
                    <StatusBadge status={o.status} />
                    <StatusBadge status={o.payment_status === "paid" ? "paid" : o.payment_method === "cod" ? "cash_on_delivery" : "payment_pending"} />
                  </div>
                  <div className="mt-1 text-xs text-charcoal-500">{dateTime(o.created_at)}</div>
                  <ul className="mt-3 space-y-1 text-sm">
                    {o.items.map((i: any) => <li key={i.code}>{i.quantity} × {i.title} <span className="text-charcoal-400">({rupees(i.unit_price_inr)} each)</span></li>)}
                  </ul>
                </div>
                <div className="text-sm">
                  <div className="font-medium">{o.buyer_name}</div>
                  <div className="text-charcoal-600">{o.address_line}</div>
                  <div className="text-charcoal-600">{o.city} {o.pincode}</div>
                  <div className="text-charcoal-600">{o.buyer_phone}</div>
                </div>
                <div className="text-right">
                  <div className="text-xl font-semibold tabular-nums">{rupees(o.amount_inr)}</div>
                  {o.status === "awaiting_payment" ? <div className="mt-2 text-xs text-charcoal-500">Waiting for payment</div>
                    : o.delivered ? <div className="mt-2 text-sm font-medium text-forest-700">Delivered</div>
                    : o.shipped ? <Button className="mt-2" variant="secondary" loading={deliver.isPending && deliver.variables === o.order_code} onClick={() => deliver.mutate(o.order_code)}>Mark delivered</Button>
                    : <Button className="mt-2" loading={ship.isPending && ship.variables === o.order_code} onClick={() => ship.mutate(o.order_code)}>Mark shipped</Button>}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
