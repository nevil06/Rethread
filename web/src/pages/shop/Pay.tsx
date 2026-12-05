import { useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Button, cx, ErrorState, LoadingState, Notice } from "../../components/ui";
import * as I from "../../components/Icons";
import { api } from "../../lib/api";
import { tr } from "../../lib/i18n";
import { useGet } from "../../lib/query";
import { rupees } from "../../lib/format";

// Two modes, chosen by the server (/api/shop/payment-config):
// * razorpay: Razorpay Checkout in test mode. The server creates the Razorpay order for the
//   amount it computed and verifies the payment signature; this page only opens the window.
// * simulated: no gateway keys set, so a button stands in for the UPI app. Deliberately no real
//   UPI ID or QR: scanning one in a demo could send real money to a stranger.
const APPS = ["Any UPI app", "BHIM", "Google Pay", "PhonePe", "Paytm"];
const CHECKOUT_JS = "https://checkout.razorpay.com/v1/checkout.js";

declare global {
  interface Window { Razorpay?: any }
}

function loadCheckout(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = CHECKOUT_JS;
    s.onload = () => resolve();
    s.onerror = () => { s.remove(); reject(new Error("Could not load Razorpay. Check the internet connection and try again.")); };
    document.body.appendChild(s);
  });
}

export default function Pay() {
  const { code = "" } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const order = useGet<any>(`/api/shop/orders/${code}`);
  const gateway = useGet<{ gateway: string }>("/api/shop/payment-config", false);
  const [app, setApp] = useState(APPS[0]);
  const [busy, setBusy] = useState<"pay" | "cancel" | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (order.isLoading || gateway.isLoading) return <LoadingState />;
  if (order.error) return <div className="mx-auto max-w-lg px-4 py-10"><ErrorState error={order.error} /></div>;
  const o = order.data;
  if (o.status !== "awaiting_payment" && !busy) return <Navigate to={`/order/${o.code}`} replace />;
  const razorpay = gateway.data?.gateway === "razorpay";
  const fail = (e: unknown) => { setError((e as Error).message); setBusy(null); };
  // Show the paid order at once instead of the cached "awaiting payment" copy.
  const paidAndGo = (summary: any) => {
    qc.setQueryData([`/api/shop/orders/${o.code}`], summary);
    navigate(`/order/${o.code}`, { replace: true });
  };

  const cancel = async () => {
    setBusy("cancel");
    setError(null);
    try {
      await api.post(`/api/shop/orders/${o.code}/cancel`);
      navigate("/cart", { replace: true });
    } catch (e) { fail(e); }
  };

  const paySimulated = async () => {
    setBusy("pay");
    setError(null);
    try {
      paidAndGo(await api.post(`/api/shop/orders/${o.code}/pay`));
    } catch (e) { fail(e); }
  };

  const payRazorpay = async () => {
    setBusy("pay");
    setError(null);
    try {
      await loadCheckout();
      const c = await api.post<any>(`/api/shop/orders/${o.code}/razorpay`);
      const rzp = new window.Razorpay({
        key: c.key_id, order_id: c.razorpay_order_id, amount: c.amount, currency: c.currency,
        name: "Rethread", description: `${tr("Order")} ${o.code}`, prefill: c.prefill,
        notes: { rethread_order: o.code }, theme: { color: "#2f5d46" },
        handler: async (r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          try {
            paidAndGo(await api.post(`/api/shop/orders/${o.code}/razorpay/verify`, r));
          } catch (e) { fail(e); }
        },
        modal: { ondismiss: () => setBusy((b) => (b === "pay" ? null : b)), confirm_close: true },
      });
      rzp.on("payment.failed", (r: any) => {
        setError(`${tr("Payment failed")}: ${r?.error?.description ?? tr("Please try again")}`);
      });
      rzp.open();
    } catch (e) { fail(e); }
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <div className="overflow-hidden rounded-3xl border border-sand-200 bg-white shadow-lift">
        <div className="bg-forest-900 px-6 py-5 text-white">
          <div className="text-xs uppercase tracking-[0.16em] text-sage-300">{razorpay ? "Secure checkout · Razorpay test mode" : "Rethread secure checkout · demo"}</div>
          <div className="mt-1 flex items-end justify-between">
            <div className="text-sm text-forest-100/80">Order <span className="font-mono">{o.code}</span></div>
            <div className="text-3xl font-semibold tabular-nums">{rupees(o.total_inr)}</div>
          </div>
        </div>
        <div className="space-y-5 p-6">
          {razorpay ? (
            <>
              <div className="flex items-start gap-3 rounded-2xl bg-sand-50 p-4 text-sm text-charcoal-700">
                <I.IconShield size={20} className="mt-0.5 shrink-0 text-forest-700" />
                <div>
                  <div className="font-medium text-charcoal-800">Pay with UPI, card or netbanking</div>
                  <p className="mt-1">Razorpay opens in a secure window. Your card or UPI details go to Razorpay, never to Rethread.</p>
                </div>
              </div>
              <Notice>Test mode: no real money moves. Use test card 4100 2800 0000 1007 with any future expiry, any CVV and any OTP of 4 or more digits.</Notice>
            </>
          ) : (
            <>
              <div>
                <div className="text-sm font-medium">Pay with</div>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {APPS.map((a) => (
                    <button key={a} onClick={() => setApp(a)} aria-pressed={app === a}
                      className={cx("rounded-xl border px-3 py-2.5 text-sm font-medium", app === a ? "border-forest-600 bg-forest-50 text-forest-800" : "border-sand-200 hover:border-forest-300")}>{a}</button>
                  ))}
                </div>
              </div>
              <Notice>Simulated payment: pressing the button marks this order as paid. No money moves and no UPI app is opened.</Notice>
            </>
          )}
          {error && <Notice tone="warn">{error}</Notice>}
          <Button className="w-full py-3 text-base" loading={busy === "pay"} disabled={!!busy} onClick={razorpay ? payRazorpay : paySimulated}>
            <I.IconShield size={18} /> {razorpay ? <>Pay {rupees(o.total_inr)}</> : <>Pay {rupees(o.total_inr)} via {app}</>}
          </Button>
          <button onClick={cancel} disabled={!!busy} className="w-full text-sm text-charcoal-500 underline hover:text-red-600">
            Cancel order and release the items
          </button>
        </div>
      </div>
    </div>
  );
}
