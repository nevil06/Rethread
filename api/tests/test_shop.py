import threading

from conftest import sql
from test_privacy import _assert_clean

from app import db
from app.schemas import OrderCreate
from app.services import shop

BUYER = {"buyer_name": "Demo Buyer", "buyer_phone": "9876543210", "address_line": "12 Demo Street, Kengeri",
         "city": "Bengaluru", "pincode": "560060", "consent": True}


def _product(title_part: str) -> dict:
    return next(p for p in sql("SELECT code, title, price_inr, quantity, units_sold FROM products ORDER BY title")
                if title_part in p["title"])


def _order(api, items, method="upi", **extra):
    return api.client.post("/api/shop/orders", json={**BUYER, "payment_method": method, "items": items, **extra})


def test_storefront_lists_priced_products_without_private_data(api):
    items = api.client.get("/api/shop/products").json()
    assert len(items) == 12 and all(i["price_inr"] > 0 and i["available"] > 0 for i in items)
    assert {i["maker_name"] for i in items} >= {"Navachetana Rehabilitation Centre (fictional NGO 3)"}
    _assert_clean(items)
    clothing = api.client.get("/api/shop/products?type=clothing").json()
    assert clothing and all(i["product_type"] == "clothing" for i in clothing)


def test_upi_order_reserves_stock_then_pay_is_idempotent(api):
    kurta = _product("Kurta")
    r = _order(api, [{"code": kurta["code"], "quantity": 2}])
    assert r.status_code == 201, r.text
    order = r.json()
    assert order["status"] == "awaiting_payment" and order["total_inr"] == 2 * kurta["price_inr"]
    assert _product("Kurta")["units_sold"] == 2
    for _ in range(2):  # a double-click pays once
        paid = api.client.post(f"/api/shop/orders/{order['code']}/pay").json()
        assert paid["payment_status"] == "paid" and paid["status"] == "placed"
    assert sql("SELECT count(*) AS n FROM audit_log WHERE action = 'order.paid'")[0]["n"] == 1


def test_public_order_page_hides_buyer_details(api):
    code = _order(api, [{"code": _product("Jhola")["code"], "quantity": 1}], method="cod").json()["code"]
    text = api.client.get(f"/api/shop/orders/{code}").text
    for private in ("9876543210", "Demo Street", "Demo Buyer"):
        assert private not in text


def test_cannot_oversell_or_order_without_consent(api):
    runner = _product("Table Runner")  # 4 in stock
    r = _order(api, [{"code": runner["code"], "quantity": 5}])
    assert r.status_code == 409 and "left in stock" in r.json()["detail"]
    r = _order(api, [{"code": runner["code"], "quantity": 1}], consent=False)
    assert r.status_code == 422


def test_cancelling_unpaid_order_returns_stock(api):
    sleeve = _product("Laptop Sleeve")
    code = _order(api, [{"code": sleeve["code"], "quantity": 3}]).json()["code"]
    assert _product("Laptop Sleeve")["units_sold"] == 3
    assert api.client.post(f"/api/shop/orders/{code}/cancel").json()["status"] == "cancelled"
    assert _product("Laptop Sleeve")["units_sold"] == 0
    assert api.client.post(f"/api/shop/orders/{code}/pay").status_code == 409


def test_concurrent_buyers_cannot_both_get_the_last_units(api):
    runner = _product("Table Runner")  # 4 in stock; two buyers each want 3
    results = []

    def buy():
        body = OrderCreate(**{**BUYER, "payment_method": "cod", "items": [{"code": runner["code"], "quantity": 3}]})
        try:
            with db.pool.connection() as conn:
                results.append(shop.create_order(conn, body)["code"])
        except Exception as exc:  # the loser gets a 409 HTTPException
            results.append(type(exc).__name__)

    threads = [threading.Thread(target=buy) for _ in range(2)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert sum(1 for r in results if r.startswith("ORD-")) == 1
    assert _product("Table Runner")["units_sold"] == 3


def test_maker_sees_and_ships_only_their_orders(api):
    kurta, pouch = _product("Kurta"), _product("Denim Pouch")  # ngo3 and ngo2 products
    code = _order(api, [{"code": kurta["code"], "quantity": 1}, {"code": pouch["code"], "quantity": 1}],
                  method="cod").json()["code"]
    ngo3_sales = api.get("ngo3", "/api/maker/sales").json()
    assert len(ngo3_sales) == 1 and [i["title"] for i in ngo3_sales[0]["items"]] == [kurta["title"]]
    assert ngo3_sales[0]["address_line"] == BUYER["address_line"]  # the maker ships, so it sees the address
    assert api.post("ngo3", f"/api/maker/sales/{code}/ship").json()["status"] == "placed"  # ngo2 still to ship
    assert api.post("ngo2", f"/api/maker/sales/{code}/ship").json()["status"] == "shipped"
    admin = api.get("admin", "/api/admin/orders").json()
    assert admin[0]["code"] == code and admin[0]["status"] == "shipped"


def test_maker_can_price_only_their_own_products(api):
    pouch = _product("Denim Pouch")  # belongs to ngo2
    assert api.patch("ngo3", f"/api/products/{pouch['code']}/listing", json={"price_inr": 1}).status_code == 403
    r = api.patch("ngo2", f"/api/products/{pouch['code']}/listing", json={"price_inr": 375})
    assert r.status_code == 200 and r.json()["price_inr"] == 375


def test_buyer_key_unlocks_delivery_address(api):
    placed = _order(api, [{"code": _product("Jhola")["code"], "quantity": 1}], method="cod").json()
    assert placed["access_key"] and placed["delivery"]["address_line"] == BUYER["address_line"]
    url = f"/api/shop/orders/{placed['code']}"
    assert api.client.get(url).json()["delivery"] is None
    assert api.client.get(url, headers={"X-Order-Key": "wrong"}).json()["delivery"] is None
    mine = api.client.get(url, headers={"X-Order-Key": placed["access_key"]}).json()
    assert mine["delivery"]["buyer_phone"] == BUYER["buyer_phone"] and "access_key" not in mine


def test_maker_marks_delivered_after_shipping(api):
    kurta, pouch = _product("Kurta"), _product("Denim Pouch")  # ngo3 and ngo2 products
    code = _order(api, [{"code": kurta["code"], "quantity": 1}, {"code": pouch["code"], "quantity": 1}],
                  method="cod").json()["code"]
    assert api.post("ngo3", f"/api/maker/sales/{code}/deliver").status_code == 409  # not shipped yet
    for maker in ("ngo3", "ngo2"):
        api.post(maker, f"/api/maker/sales/{code}/ship")
    assert api.post("ngo3", f"/api/maker/sales/{code}/deliver").json()["status"] == "shipped"  # ngo2 still out
    assert api.post("ngo2", f"/api/maker/sales/{code}/deliver").json()["status"] == "delivered"
    summary = api.client.get(f"/api/shop/orders/{code}").json()
    assert summary["status"] == "delivered" and summary["delivered_at"]
    assert all(i["delivered_at"] for i in summary["items"])


# ---------------------------------------------------------------- Razorpay (test mode)

def _razorpay_on(monkeypatch, created: list | None = None):
    """Turn on fake test keys and stub the Razorpay 'create order' call (no network in tests)."""
    from dataclasses import replace

    from app import config
    from app.services import razorpay

    monkeypatch.setattr(config, "settings", replace(config.settings, razorpay_key_id="rzp_test_dummy",
                                                    razorpay_key_secret="test_secret_123"))

    class Resp:
        status_code = 200

        def __init__(self, n):
            self.n = n

        def json(self):
            return {"id": f"order_TEST{self.n}"}

    def fake_post(url, auth, json, timeout):
        assert auth == ("rzp_test_dummy", "test_secret_123") and url.endswith("/orders")
        if created is not None:
            created.append(json)
        return Resp(len(created or []))

    monkeypatch.setattr(razorpay.httpx, "post", fake_post)


def _sign(order_id: str, payment_id: str, secret: str = "test_secret_123") -> str:
    import hashlib
    import hmac
    return hmac.new(secret.encode(), f"{order_id}|{payment_id}".encode(), hashlib.sha256).hexdigest()


def test_payment_config_reports_gateway(api, monkeypatch):
    assert api.client.get("/api/shop/payment-config").json() == {"gateway": "simulated", "key_id": None}
    _razorpay_on(monkeypatch)
    assert api.client.get("/api/shop/payment-config").json() == {"gateway": "razorpay", "key_id": "rzp_test_dummy"}


def test_razorpay_payment_verified_by_signature(api, monkeypatch):
    created = []
    _razorpay_on(monkeypatch, created)
    kurta = _product("Kurta")
    placed = _order(api, [{"code": kurta["code"], "quantity": 2}]).json()
    code, key = placed["code"], {"X-Order-Key": placed["access_key"]}

    start = api.client.post(f"/api/shop/orders/{code}/razorpay", headers=key).json()
    assert start["amount"] == 2 * kurta["price_inr"] * 100 and start["currency"] == "INR"
    assert start["prefill"]["contact"] == BUYER["buyer_phone"]
    assert created[0]["amount"] == start["amount"] and created[0]["receipt"] == code
    again = api.client.post(f"/api/shop/orders/{code}/razorpay").json()  # retry reuses the Razorpay order
    assert again["razorpay_order_id"] == start["razorpay_order_id"] and len(created) == 1
    assert again["prefill"] == {}  # no buyer details without the key

    # The simulated button is closed while Razorpay is on, so nobody can skip paying.
    assert api.client.post(f"/api/shop/orders/{code}/pay").status_code == 409

    rp = start["razorpay_order_id"]
    bad = {"razorpay_order_id": rp, "razorpay_payment_id": "pay_FAKE", "razorpay_signature": _sign(rp, "pay_X")}
    assert api.client.post(f"/api/shop/orders/{code}/razorpay/verify", json=bad).status_code == 400
    wrong_order = {"razorpay_order_id": "order_OTHER", "razorpay_payment_id": "pay_1",
                   "razorpay_signature": _sign("order_OTHER", "pay_1")}
    assert api.client.post(f"/api/shop/orders/{code}/razorpay/verify", json=wrong_order).status_code == 409
    assert api.client.get(f"/api/shop/orders/{code}").json()["payment_status"] == "pending"

    good = {"razorpay_order_id": rp, "razorpay_payment_id": "pay_GOOD1", "razorpay_signature": _sign(rp, "pay_GOOD1")}
    for _ in range(2):  # the success handler can fire twice; it pays once
        paid = api.client.post(f"/api/shop/orders/{code}/razorpay/verify", json=good, headers=key).json()
        assert paid["payment_status"] == "paid" and paid["status"] == "placed"
        assert paid["razorpay_payment_id"] == "pay_GOOD1" and paid["delivery"]["pincode"] == BUYER["pincode"]
    assert sql("SELECT count(*) AS n FROM audit_log WHERE action = 'order.paid'")[0]["n"] == 1
    admin = api.get("admin", "/api/admin/orders").json()
    assert admin[0]["razorpay_payment_id"] == "pay_GOOD1"


def test_razorpay_unreachable_gives_clear_error(api, monkeypatch):
    import httpx

    from app.services import razorpay
    _razorpay_on(monkeypatch)

    def offline(*a, **kw):
        raise httpx.ConnectError("no network")

    monkeypatch.setattr(razorpay.httpx, "post", offline)
    code = _order(api, [{"code": _product("Jhola")["code"], "quantity": 1}]).json()["code"]
    r = api.client.post(f"/api/shop/orders/{code}/razorpay")
    assert r.status_code == 502 and "Razorpay" in r.json()["detail"]
    assert api.client.get(f"/api/shop/orders/{code}").json()["status"] == "awaiting_payment"
