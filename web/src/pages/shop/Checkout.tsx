import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Button, cx, Field, Input, Notice, Textarea } from "../../components/ui";
import { api, orderKeys } from "../../lib/api";
import { useGet } from "../../lib/query";
import { useCart } from "../../lib/cart";
import { rupees } from "../../lib/format";
import { ProductImage } from "../products/ProductList";

const schema = z.object({
  buyer_name: z.string().trim().min(2, "Enter your name"),
  buyer_phone: z.string().trim().regex(/^[0-9+\- ]{10,15}$/, "Enter a 10-digit mobile number"),
  buyer_email: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
  address_line: z.string().trim().min(5, "Enter house, street and area"),
  city: z.string().trim().min(2, "Enter your city"),
  pincode: z.string().trim().regex(/^[1-9][0-9]{5}$/, "Enter a 6-digit PIN code"),
  payment_method: z.enum(["upi", "cod"]),
  consent: z.literal(true, { errorMap: () => ({ message: "Please agree so the maker can ship to you" }) }),
});
type Form = z.infer<typeof schema>;

const METHODS = (razorpay: boolean) => [
  razorpay
    ? { id: "upi", title: "Pay online", text: "UPI, card or netbanking through Razorpay (test mode)" }
    : { id: "upi", title: "UPI", text: "Pay now with any UPI app (simulated in this demo)" },
  { id: "cod", title: "Cash on delivery", text: "Pay the courier when it arrives" },
] as const;

export default function Checkout() {
  const cart = useCart();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const gateway = useGet<{ gateway: string }>("/api/shop/payment-config", false);
  const razorpay = gateway.data?.gateway === "razorpay";
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema), defaultValues: { payment_method: "upi", city: "Bengaluru" },
  });
  if (!cart.lines.length) return <Navigate to="/cart" replace />;
  const method = watch("payment_method");

  const submit = async (f: Form) => {
    setError(null);
    try {
      const order = await api.post<{ code: string; status: string; access_key: string }>("/api/shop/orders", {
        ...f, buyer_email: f.buyer_email || undefined, items: cart.lines.map((l) => ({ code: l.code, quantity: l.quantity })),
      });
      orderKeys.set(order.code, order.access_key);
      cart.clear();
      navigate(order.status === "awaiting_payment" ? `/pay/${order.code}` : `/order/${order.code}`, { replace: true });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="font-display text-3xl font-semibold tracking-tight">Checkout</h1>
      <form onSubmit={handleSubmit(submit)} noValidate className="mt-6 grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <section className="rounded-2xl border border-sand-200 bg-white p-6">
            <h2 className="text-lg font-semibold">Delivery address</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Full name" htmlFor="buyer_name" required error={errors.buyer_name?.message}><Input id="buyer_name" autoComplete="name" {...register("buyer_name")} /></Field>
              <Field label="Mobile number" htmlFor="buyer_phone" required error={errors.buyer_phone?.message}><Input id="buyer_phone" type="tel" autoComplete="tel" {...register("buyer_phone")} /></Field>
              <div className="sm:col-span-2"><Field label="Email (optional)" htmlFor="buyer_email" error={errors.buyer_email?.message}><Input id="buyer_email" type="email" autoComplete="email" {...register("buyer_email")} /></Field></div>
              <div className="sm:col-span-2"><Field label="Address" htmlFor="address_line" required error={errors.address_line?.message}><Textarea id="address_line" rows={2} autoComplete="street-address" placeholder="House no., street, area, landmark" {...register("address_line")} /></Field></div>
              <Field label="City" htmlFor="city" required error={errors.city?.message}><Input id="city" autoComplete="address-level2" {...register("city")} /></Field>
              <Field label="PIN code" htmlFor="pincode" required error={errors.pincode?.message}><Input id="pincode" inputMode="numeric" autoComplete="postal-code" maxLength={6} {...register("pincode")} /></Field>
            </div>
          </section>

          <section className="rounded-2xl border border-sand-200 bg-white p-6">
            <h2 className="text-lg font-semibold">Payment</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Payment method">
              {METHODS(razorpay).map((m) => (
                <label key={m.id} className={cx("cursor-pointer rounded-xl border p-4 transition", method === m.id ? "border-forest-600 bg-forest-50 ring-2 ring-forest-500/30" : "border-sand-200 hover:border-forest-300")}>
                  <input type="radio" value={m.id} className="sr-only" {...register("payment_method")} />
                  <div className="font-medium">{m.title}</div>
                  <div className="mt-1 text-sm text-charcoal-500">{m.text}</div>
                </label>
              ))}
            </div>
            <p className="mt-3 text-xs text-charcoal-500">{razorpay
              ? "Razorpay test mode: use Razorpay's test UPI ID or test card. No real money moves, and card details go to Razorpay, never to Rethread."
              : "This is a demonstration store: no real payment is taken and no card details are ever requested."}</p>
          </section>

          <label className="flex items-start gap-2.5 rounded-xl border border-sand-200 bg-sand-50 p-3 text-sm text-charcoal-700">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-forest-600" aria-invalid={!!errors.consent} {...register("consent")} />
            <span>I agree to share my name, phone and address with the makers in this order so they can ship it, as described in the <Link to="/privacy" target="_blank" className="font-medium text-forest-700 underline">privacy notice</Link>.</span>
          </label>
          {errors.consent && <p className="-mt-4 text-xs text-red-600" role="alert">{errors.consent.message}</p>}
          {error && <Notice tone="warn">{error}</Notice>}
        </div>

        <aside className="h-fit space-y-4 rounded-2xl border border-sand-200 bg-white p-5 lg:sticky lg:top-24">
          <h2 className="font-semibold">Order summary</h2>
          <ul className="space-y-3">
            {cart.lines.map((l) => (
              <li key={l.code} className="flex items-center gap-3 text-sm">
                <ProductImage path={l.photo_path} className="h-12 w-12 rounded-lg" />
                <span className="min-w-0 flex-1"><span className="block truncate">{l.title}</span><span className="text-xs text-charcoal-500">Qty {l.quantity}</span></span>
                <span className="tabular-nums">{rupees(l.price_inr * l.quantity)}</span>
              </li>
            ))}
          </ul>
          <div className="flex justify-between border-t border-sand-200 pt-3 text-lg font-semibold"><span>Total</span><span className="tabular-nums">{rupees(cart.total)}</span></div>
          <Button type="submit" loading={isSubmitting} className="w-full py-3">{method === "upi" ? `Continue to pay ${rupees(cart.total)}` : "Place order"}</Button>
        </aside>
      </form>
    </div>
  );
}
