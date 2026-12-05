import { Link, useParams } from "react-router-dom";
import { ButtonLink, cx, ErrorState, LoadingState, StatusBadge } from "../../components/ui";
import * as I from "../../components/Icons";
import { useGet } from "../../lib/query";
import { dateOnly, dateTime, rupees } from "../../lib/format";
import { ProductImage } from "../products/ProductList";

// Makers ship from Bengaluru-area hubs; this is the promise shown to the buyer, not a courier ETA.
const DELIVERY_DAYS = [3, 7];
const addDays = (iso: string, n: number) => new Date(new Date(iso).getTime() + n * 86400000).toISOString();

function Tracker({ o }: { o: any }) {
  const shippedAt = o.items.every((i: any) => i.shipped_at) ? o.items.map((i: any) => i.shipped_at).sort().reverse()[0] : null;
  const steps = [
    { title: "Order booked", when: o.paid_at ?? o.created_at, icon: <I.IconCheck size={18} /> },
    { title: "Shipped", when: shippedAt, icon: <I.IconTruck size={18} /> },
    { title: "Delivered", when: o.delivered_at, icon: <I.IconHouse size={18} /> },
  ];
  const reached = steps.filter((s) => s.when).length;
  return (
    <ol className="grid grid-cols-3 gap-2" aria-label="Order progress">
      {steps.map((s, i) => {
        const done = i < reached;
        return (
          <li key={s.title} className="relative flex flex-col items-center text-center">
            {i > 0 && <span aria-hidden className={cx("absolute right-1/2 top-5 h-0.5 w-full -translate-y-1/2", done ? "bg-forest-500" : "bg-sand-200")} />}
            <span className={cx("relative z-10 flex h-10 w-10 items-center justify-center rounded-full ring-4 ring-white",
              done ? "bg-forest-600 text-white" : i === reached ? "bg-forest-50 text-forest-700 ring-forest-100" : "bg-sand-100 text-charcoal-400")}>{s.icon}</span>
            <span className={cx("mt-2 text-sm font-medium", done ? "text-charcoal-800" : "text-charcoal-400")}>{s.title}</span>
            <span className="text-xs text-charcoal-500">{s.when ? dateOnly(s.when) : i === reached ? "Next" : ""}</span>
          </li>
        );
      })}
    </ol>
  );
}

export default function OrderConfirmation() {
  const { code = "" } = useParams();
  const order = useGet<any>(`/api/shop/orders/${code}`);
  if (order.isLoading) return <LoadingState />;
  if (order.error) return <div className="mx-auto max-w-lg px-4 py-10"><ErrorState error={order.error} /></div>;
  const o = order.data;
  const cancelled = o.status === "cancelled";
  const unpaid = o.status === "awaiting_payment";
  const paid = o.payment_status === "paid";
  const d = o.delivery;
  const heading = cancelled ? "Order cancelled"
    : unpaid ? "Waiting for payment"
    : o.status === "delivered" ? "Your order has been delivered"
    : paid ? "Payment successful, your order is booked"
    : "Your order is booked";

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <div className="text-center">
        <div className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${cancelled || unpaid ? "bg-sand-100 text-charcoal-500" : "bg-forest-100 text-forest-700"}`}>
          {cancelled ? <I.IconX size={30} /> : unpaid ? <I.IconClock size={30} /> : <I.IconCheck size={30} />}
        </div>
        <h1 className="mt-4 font-display text-3xl font-semibold tracking-tight [text-wrap:balance]">{heading}</h1>
        <p className="mt-2 text-charcoal-500">Order <span translate="no" className="font-mono font-medium text-charcoal-800">{o.code}</span> · {dateTime(o.created_at)}</p>
        <div className="mt-3 flex justify-center gap-2"><StatusBadge status={o.status} />
          <StatusBadge status={paid ? "paid" : o.payment_method === "cod" ? "cash_on_delivery" : "payment_pending"} /></div>
        {unpaid && <div className="mt-4"><ButtonLink to={`/pay/${o.code}`}>Complete payment</ButtonLink></div>}
      </div>

      {!cancelled && !unpaid && (
        <section className="mt-8 rounded-2xl border border-sand-200 bg-white p-5">
          <Tracker o={o} />
          {o.status !== "delivered" && (
            <p className="mt-5 rounded-xl bg-sage-50 px-4 py-3 text-center text-sm text-charcoal-700">
              Estimated delivery: <span className="font-semibold text-forest-800">{dateOnly(addDays(o.created_at, DELIVERY_DAYS[0]))} – {dateOnly(addDays(o.created_at, DELIVERY_DAYS[1]))}</span>
            </p>
          )}
        </section>
      )}

      {!cancelled && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <section className="rounded-2xl border border-sand-200 bg-white p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-charcoal-500"><I.IconTruck size={16} /> Delivering to</h2>
            {d ? (
              <address translate="no" className="mt-3 text-sm not-italic leading-relaxed text-charcoal-700">
                <div className="font-semibold text-charcoal-900">{d.buyer_name}</div>
                <div>{d.address_line}</div>
                <div>{d.city} {d.pincode}</div>
                <div className="mt-1">{d.buyer_phone}</div>
                {d.buyer_email && <div>{d.buyer_email}</div>}
              </address>
            ) : (
              <p className="mt-3 text-sm text-charcoal-600"><span translate="no">{o.city}</span>. <span>For privacy, the full address shows only on the device that placed the order.</span></p>
            )}
          </section>
          <section className="rounded-2xl border border-sand-200 bg-white p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-charcoal-500"><I.IconShield size={16} /> Payment</h2>
            <dl className="mt-3 space-y-1.5 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-charcoal-500">Method</dt>
                <dd className="font-medium">{o.payment_method === "cod" ? "Cash on delivery" : o.razorpay_payment_id ? "Razorpay" : "UPI"}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-charcoal-500">Amount</dt>
                <dd className="font-medium tabular-nums">{rupees(o.total_inr)}</dd></div>
              {o.paid_at && <div className="flex justify-between gap-3"><dt className="text-charcoal-500">Paid on</dt><dd>{dateTime(o.paid_at)}</dd></div>}
              {o.razorpay_payment_id && <div className="flex justify-between gap-3"><dt className="text-charcoal-500">Payment ID</dt>
                <dd translate="no" className="break-all font-mono text-xs">{o.razorpay_payment_id}</dd></div>}
              {o.payment_method === "cod" && !paid && <p className="pt-1 text-xs text-charcoal-500">Pay the courier when your order arrives.</p>}
            </dl>
          </section>
        </div>
      )}

      <ul className="mt-6 divide-y divide-sand-200 rounded-2xl border border-sand-200 bg-white">
        {o.items.map((i: any) => (
          <li key={i.code} className="flex items-center gap-4 p-4">
            <ProductImage path={i.photo_path} className="h-16 w-16 rounded-xl" />
            <div className="min-w-0 flex-1">
              <div className="font-medium">{i.title}</div>
              <div className="text-xs text-charcoal-500">{i.maker_name} · Qty {i.quantity}</div>
              <div className="mt-1 text-xs">{i.delivered_at ? <span className="text-forest-700">Delivered {dateTime(i.delivered_at)}</span>
                : i.shipped_at ? <span className="text-forest-700">Shipped {dateTime(i.shipped_at)}</span>
                : <span className="text-charcoal-400">Being prepared by the maker</span>}</div>
            </div>
            <div className="text-right">
              <div className="font-semibold tabular-nums">{rupees(i.unit_price_inr * i.quantity)}</div>
              <Link to={`/p/${i.code}`} className="text-xs text-forest-700 underline">Material passport</Link>
            </div>
          </li>
        ))}
        <li className="flex justify-between p-4 text-lg font-semibold"><span>Total</span><span className="tabular-nums">{rupees(o.total_inr)}</span></li>
      </ul>

      {!cancelled && (
        <div className="mt-6 rounded-2xl bg-sage-50 p-5 text-sm text-charcoal-700">
          <div className="font-semibold text-forest-800">What your purchase did</div>
          <p className="mt-1">These items were sewn from fabric offcuts collected from homes and tailoring shops, which earned money for every kilogram. The makers are paid for their work, and each item's QR passport shows its full journey.</p>
        </div>
      )}
      <div className="mt-6 text-center"><ButtonLink to="/shop" variant="secondary">Continue shopping</ButtonLink></div>
    </div>
  );
}
