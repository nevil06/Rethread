"""Marketplace: public storefront, guest checkout with Razorpay (or simulated) payment, and maker sales."""
import psycopg
from fastapi import APIRouter, Depends, Header

from ..db import get_conn
from ..errors import forbidden, not_found
from ..schemas import OrderCreate, ProductListingBody, RazorpayVerifyBody
from ..security import CurrentUser, require_roles
from ..services import razorpay, shop
from ..services.audit import audit

router = APIRouter(prefix="/api", tags=["shop"])
maker_only = require_roles("maker")


@router.get("/shop/products")
def storefront(type: str | None = None, q: str | None = None, conn: psycopg.Connection = Depends(get_conn)):
    return shop.list_products(conn, type, q)


@router.get("/shop/products/{code}")
def storefront_product(code: str, conn: psycopg.Connection = Depends(get_conn)):
    return shop.get_product(conn, code)


@router.post("/shop/orders", status_code=201)
def place_order(body: OrderCreate, conn: psycopg.Connection = Depends(get_conn)):
    return shop.create_order(conn, body)


@router.get("/shop/payment-config")
def payment_config():
    return razorpay.public_config()


@router.get("/shop/orders/{code}")
def order_status(code: str, x_order_key: str | None = Header(default=None),
                 conn: psycopg.Connection = Depends(get_conn)):
    return shop.order_summary(conn, code, x_order_key)


@router.post("/shop/orders/{code}/razorpay")
def start_razorpay(code: str, x_order_key: str | None = Header(default=None),
                   conn: psycopg.Connection = Depends(get_conn)):
    with conn.transaction():
        order = shop.lock_order(conn, code)
        checkout = razorpay.create_gateway_order(conn, order)
    if not shop.key_matches(order["access_key"], x_order_key):
        checkout["prefill"] = {}  # buyer details only for the browser that placed the order
    return checkout


@router.post("/shop/orders/{code}/razorpay/verify")
def verify_razorpay(code: str, body: RazorpayVerifyBody, x_order_key: str | None = Header(default=None),
                    conn: psycopg.Connection = Depends(get_conn)):
    with conn.transaction():
        order = shop.lock_order(conn, code)
        razorpay.verify_payment(conn, order, body.razorpay_order_id, body.razorpay_payment_id, body.razorpay_signature)
    return shop.order_summary(conn, code, x_order_key)


@router.post("/shop/orders/{code}/pay")
def pay(code: str, conn: psycopg.Connection = Depends(get_conn)):
    return shop.pay_order(conn, code)


@router.post("/shop/orders/{code}/cancel")
def cancel(code: str, conn: psycopg.Connection = Depends(get_conn)):
    return shop.cancel_unpaid_order(conn, code)


@router.get("/maker/sales")
def my_sales(user: CurrentUser = Depends(maker_only), conn=Depends(get_conn)):
    return shop.maker_sales(conn, user.id)


@router.post("/maker/sales/{order_code}/ship")
def ship(order_code: str, user: CurrentUser = Depends(maker_only), conn=Depends(get_conn)):
    return shop.ship_items(conn, order_code, user.id, user.id)


@router.post("/maker/sales/{order_code}/deliver")
def deliver(order_code: str, user: CurrentUser = Depends(maker_only), conn=Depends(get_conn)):
    return shop.deliver_items(conn, order_code, user.id, user.id)


@router.patch("/products/{code}/listing")
def update_listing(code: str, body: ProductListingBody, user: CurrentUser = Depends(maker_only),
                   conn=Depends(get_conn)):
    row = conn.execute("SELECT maker_id FROM products WHERE code = %s FOR UPDATE", (code,)).fetchone()
    if row is None:
        raise not_found("Product not found")
    if not user.is_admin and row["maker_id"] != user.id:
        raise forbidden("This product belongs to another maker")
    result = shop.set_listing(conn, code, body.price_inr, body.artisan_note)
    audit(conn, user.id, "product.listing", "product", code, body.model_dump(exclude_none=True))
    return result
