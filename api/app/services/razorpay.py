"""Razorpay payment gateway (test mode) for marketplace orders.

Flow: the server creates a Razorpay order for the amount it computed itself, the
browser opens Razorpay Checkout with that order id, and on success the server
checks Razorpay's signature before marking our order paid. The key secret never
leaves the server; the browser only sees the public key id.
"""
import hashlib
import hmac

import httpx
import psycopg
from fastapi import HTTPException

from .. import config
from ..errors import conflict
from .audit import audit

API = "https://api.razorpay.com/v1"


def _settings():
    return config.settings  # looked up on each call so tests can swap the keys


def public_config() -> dict:
    s = _settings()
    return {"gateway": "razorpay" if s.razorpay_enabled else "simulated",
            "key_id": s.razorpay_key_id if s.razorpay_enabled else None}


def _require_enabled():
    if not _settings().razorpay_enabled:
        raise conflict("Online payment is not set up on this server; use the demo payment instead")


def create_gateway_order(conn: psycopg.Connection, order: dict) -> dict:
    """Create (or reuse) the Razorpay order for one of our unpaid orders. `order` is locked by the caller."""
    _require_enabled()
    s = _settings()
    if order["status"] != "awaiting_payment" or order["payment_method"] != "upi":
        raise conflict(f"This order cannot be paid online (status: {order['status']})")
    rp_id = order["razorpay_order_id"]
    if rp_id is None:
        try:
            r = httpx.post(f"{API}/orders", auth=(s.razorpay_key_id, s.razorpay_key_secret), timeout=15, json={
                "amount": order["total_inr"] * 100, "currency": "INR", "receipt": order["code"],
                "notes": {"rethread_order": order["code"]},
            })
        except httpx.HTTPError:
            raise HTTPException(502, "Could not reach Razorpay. Check the internet connection and try again.")
        if r.status_code in (401, 403):
            raise HTTPException(502, "Razorpay rejected the API keys. Check RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.")
        if r.status_code >= 300:
            raise HTTPException(502, f"Razorpay could not start the payment ({r.status_code})")
        rp_id = r.json()["id"]
        conn.execute("UPDATE orders SET razorpay_order_id = %s WHERE id = %s", (rp_id, order["id"]))
        audit(conn, None, "order.payment_started", "order", order["code"], {"razorpay_order_id": rp_id})
    return {
        "key_id": s.razorpay_key_id, "razorpay_order_id": rp_id, "amount": order["total_inr"] * 100,
        "currency": "INR", "order_code": order["code"],
        "prefill": {"name": order["buyer_name"], "email": order["buyer_email"] or "", "contact": order["buyer_phone"]},
    }


def signature_is_valid(razorpay_order_id: str, razorpay_payment_id: str, signature: str) -> bool:
    expected = hmac.new(_settings().razorpay_key_secret.encode(), f"{razorpay_order_id}|{razorpay_payment_id}".encode(),
                        hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


def verify_payment(conn: psycopg.Connection, order: dict, razorpay_order_id: str, razorpay_payment_id: str,
                   signature: str) -> bool:
    """Check Razorpay's success callback for a locked order. Returns False when it was already paid."""
    _require_enabled()
    if order["payment_status"] == "paid":
        return False  # idempotent: the success handler may fire twice
    if order["razorpay_order_id"] is None or razorpay_order_id != order["razorpay_order_id"]:
        raise conflict("This payment belongs to a different order")
    if not signature_is_valid(razorpay_order_id, razorpay_payment_id, signature):
        raise HTTPException(400, "Payment could not be verified. You have not been charged twice; please contact support.")
    if order["status"] != "awaiting_payment":
        raise conflict(f"This order cannot be paid (status: {order['status']})")
    conn.execute("""UPDATE orders SET payment_status = 'paid', status = 'placed', paid_at = now(),
                    razorpay_payment_id = %s WHERE id = %s""", (razorpay_payment_id, order["id"]))
    audit(conn, None, "order.paid", "order", order["code"],
          {"total_inr": order["total_inr"], "gateway": "razorpay", "razorpay_payment_id": razorpay_payment_id})
    return True
