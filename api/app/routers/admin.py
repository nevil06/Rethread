"""Admin control panel. Every endpoint requires the admin role.

Admins can view and manage everything, but inventory changes still go through
the same services and database constraints as everyone else; there is no
endpoint that edits stock numbers directly.
"""
from uuid import UUID

import psycopg
from fastapi import APIRouter, Depends

from ..config import settings
from ..db import get_conn
from ..errors import bad_request, conflict, forbidden, not_found
from ..schemas import AssignBody, CollectorUpdate, PickupBody, ProductStatusBody, ResetBody, ReviewBody, RoleChangeBody
from ..security import CurrentUser, require_admin
from ..services.allocation import expire_stale_reservations
from ..services.audit import audit
from ..services.collection import load_batch
from ..services import hub_stock
from ..services.collector_assignment import assign_collector
from ..services.impact import recorded_totals
from ..services.products import set_product_status
from ..services.reconciliation import inventory_reconciliation

router = APIRouter(prefix="/api/admin", tags=["admin"])


def _uuid(value: str) -> UUID:
    try:
        return UUID(value)
    except ValueError:
        raise not_found("Not found")


@router.get("/overview")
def overview(user: CurrentUser = Depends(require_admin), conn=Depends(get_conn)):
    roles = {r["role"]: r["n"] for r in conn.execute(
        "SELECT role, count(*)::int AS n FROM user_roles GROUP BY role").fetchall()}
    users = conn.execute("SELECT count(*)::int AS total, count(*) FILTER (WHERE status = 'suspended')::int AS suspended "
                         "FROM users").fetchone()
    orgs = conn.execute("SELECT count(*)::int AS total, count(*) FILTER (WHERE approval_status = 'pending')::int AS pending "
                        "FROM organisations").fetchone()
    lots = conn.execute(
        """SELECT count(*)::int AS total,
                  COALESCE(sum(available_g) FILTER (WHERE status IN ('available','partially_reserved')), 0)::int AS available_g
           FROM material_lots WHERE status <> 'withdrawn'""").fetchone()
    reqs = conn.execute(
        """SELECT count(*) FILTER (WHERE status NOT IN ('fulfilled','partially_fulfilled','cancelled'))::int AS active,
                  count(*)::int AS total FROM material_requests""").fetchone()
    batches = {r["status"]: r["n"] for r in conn.execute(
        "SELECT status, count(*)::int AS n FROM collection_batches GROUP BY status").fetchall()}
    processing = {r["status"]: r["n"] for r in conn.execute(
        "SELECT status, count(*)::int AS n FROM processing_batches GROUP BY status").fetchall()}
    products = conn.execute("SELECT count(*)::int AS n FROM products").fetchone()["n"]
    orders = conn.execute(
        """SELECT count(*) FILTER (WHERE status <> 'cancelled')::int AS total,
                  count(*) FILTER (WHERE status = 'placed')::int AS to_ship,
                  COALESCE(sum(total_inr) FILTER (WHERE payment_status = 'paid' OR status IN ('shipped','delivered')), 0)::int
                    AS revenue_inr
           FROM orders""").fetchone()
    by_fabric = conn.execute(
        """SELECT fabric_family, COALESCE(sum(available_g), 0)::int AS available_g, COALESCE(sum(allocated_g), 0)::int AS allocated_g
           FROM material_lots WHERE status <> 'withdrawn' GROUP BY fabric_family ORDER BY 2 DESC""").fetchall()
    return {
        "users": {**users, "by_role": roles},
        "organisations": orgs,
        "lots": lots,
        "requests": reqs,
        "batches": batches,
        "processing": processing,
        "products": products,
        "orders": orders,
        "weights": recorded_totals(conn),
        "available_by_fabric": by_fabric,
        "reconciliation_ok": inventory_reconciliation(conn)["ok"],
        "unassigned_batches": batches.get("proposed", 0),
    }


@router.get("/users")
def list_users(role: str | None = None, q: str | None = None, user: CurrentUser = Depends(require_admin),
               conn=Depends(get_conn)):
    return conn.execute(
        """SELECT u.id, u.username, u.display_name, u.phone, u.email, u.status, u.is_demo, u.created_at,
                  o.name AS organisation_name, o.approval_status AS organisation_status,
                  array_agg(r.role ORDER BY r.role) FILTER (WHERE r.role IS NOT NULL) AS roles,
                  sp.category AS seller_category, COALESCE(sp.locality, mp.locality) AS locality,
                  mp.maker_type
           FROM users u
           LEFT JOIN user_roles r ON r.user_id = u.id
           LEFT JOIN organisations o ON o.id = u.organisation_id
           LEFT JOIN seller_profiles sp ON sp.user_id = u.id
           LEFT JOIN maker_profiles mp ON mp.user_id = u.id
           WHERE (%s::text IS NULL OR u.username ILIKE '%%' || %s || '%%' OR u.display_name ILIKE '%%' || %s || '%%')
           GROUP BY u.id, o.id, sp.user_id, mp.user_id
           HAVING %s::text IS NULL OR %s = ANY(array_agg(r.role))
           ORDER BY u.created_at""",
        (q, q, q, role, role),
    ).fetchall()


def _set_user_status(conn, admin: CurrentUser, user_id: str, status: str) -> dict:
    uid = _uuid(user_id)
    if uid == admin.id:
        raise bad_request("You cannot change the status of your own account")
    row = conn.execute("UPDATE users SET status = %s WHERE id = %s RETURNING username, status", (status, uid)).fetchone()
    if row is None:
        raise not_found("User not found")
    audit(conn, admin.id, f"user.{'suspended' if status == 'suspended' else 'reactivated'}", "user", row["username"], {})
    return row


@router.post("/users/{user_id}/suspend")
def suspend(user_id: str, user: CurrentUser = Depends(require_admin), conn=Depends(get_conn)):
    return _set_user_status(conn, user, user_id, "suspended")


@router.post("/users/{user_id}/reactivate")
def reactivate(user_id: str, user: CurrentUser = Depends(require_admin), conn=Depends(get_conn)):
    return _set_user_status(conn, user, user_id, "active")


@router.post("/users/{user_id}/roles")
def change_role(user_id: str, body: RoleChangeBody, user: CurrentUser = Depends(require_admin), conn=Depends(get_conn)):
    uid = _uuid(user_id)
    target = conn.execute("SELECT u.*, o.approval_status FROM users u LEFT JOIN organisations o ON o.id = u.organisation_id "
                          "WHERE u.id = %s", (uid,)).fetchone()
    if target is None:
        raise not_found("User not found")
    if body.action == "revoke":
        conn.execute("DELETE FROM user_roles WHERE user_id = %s AND role = %s", (uid, body.role))
        if body.role == "collector":
            conn.execute("UPDATE collectors SET is_available = false WHERE user_id = %s", (uid,))
    else:
        if body.role in ("ngo", "collector", "processor") and target["organisation_id"] is None:
            raise bad_request("Organisation roles can only be granted to members of an organisation")
        if body.role == "seller" and not conn.execute("SELECT 1 FROM seller_profiles WHERE user_id = %s", (uid,)).fetchone():
            raise bad_request("User has no seller profile")
        if body.role == "maker" and not conn.execute("SELECT 1 FROM maker_profiles WHERE user_id = %s", (uid,)).fetchone():
            raise bad_request("User has no maker profile")
        if body.role == "collector":
            hub = conn.execute("SELECT lat, lng FROM hubs WHERE organisation_id = %s ORDER BY created_at LIMIT 1",
                               (target["organisation_id"],)).fetchone()
            lat = body.start_lat if body.start_lat is not None else (hub["lat"] if hub else None)
            lng = body.start_lng if body.start_lng is not None else (hub["lng"] if hub else None)
            if lat is None or lng is None:
                raise bad_request("Provide a start location (the organisation has no hub yet)")
            conn.execute(
                """INSERT INTO collectors (user_id, organisation_id, start_lat, start_lng, capacity_g, max_stops)
                   VALUES (%s, %s, %s, %s, %s, %s)
                   ON CONFLICT (user_id) DO UPDATE SET capacity_g = EXCLUDED.capacity_g, max_stops = EXCLUDED.max_stops,
                       start_lat = EXCLUDED.start_lat, start_lng = EXCLUDED.start_lng, is_available = true""",
                (uid, target["organisation_id"], lat, lng, body.capacity_g or 10_000, body.max_stops or 8),
            )
        conn.execute("INSERT INTO user_roles (user_id, role, granted_by) VALUES (%s, %s, %s) ON CONFLICT DO NOTHING",
                     (uid, body.role, user.id))
    audit(conn, user.id, f"role.{body.action}", "user", target["username"], {"role": body.role})
    return {"username": target["username"], "role": body.role, "action": body.action}


@router.get("/organisations")
def organisations(user: CurrentUser = Depends(require_admin), conn=Depends(get_conn)):
    return conn.execute(
        """SELECT o.*, (SELECT count(*) FROM users u WHERE u.organisation_id = o.id)::int AS members,
                  (SELECT count(*) FROM hubs h WHERE h.organisation_id = o.id)::int AS hubs,
                  (SELECT count(*) FROM collectors c WHERE c.organisation_id = o.id)::int AS collectors
           FROM organisations o ORDER BY (o.approval_status = 'pending') DESC, o.created_at""").fetchall()


@router.post("/organisations/{org_id}/review")
def review_organisation(org_id: str, body: ReviewBody, user: CurrentUser = Depends(require_admin),
                        conn=Depends(get_conn)):
    status = {"approve": "approved", "reject": "rejected", "suspend": "suspended"}[body.decision]
    row = conn.execute(
        """UPDATE organisations SET approval_status = %s, review_note = %s, reviewed_by = %s, reviewed_at = now()
           WHERE id = %s RETURNING name, approval_status""",
        (status, body.note, user.id, _uuid(org_id)),
    ).fetchone()
    if row is None:
        raise not_found("Organisation not found")
    audit(conn, user.id, f"organisation.{status}", "organisation", row["name"], {"note": body.note})
    return row


@router.get("/lots")
def all_lots(fabric: str | None = None, condition: str | None = None, status: str | None = None,
             user: CurrentUser = Depends(require_admin), conn=Depends(get_conn)):
    return conn.execute(
        """SELECT l.code, l.fabric_family, l.colour, l.format, l.condition, l.estimated_g, l.allocated_g, l.available_g,
                  l.fabric_other, l.colour_other, l.format_other,
                  l.status, l.verification, l.locality, l.is_demo, l.created_at, u.display_name AS seller_name,
                  sp.category AS seller_category
           FROM material_lots l JOIN users u ON u.id = l.seller_id JOIN seller_profiles sp ON sp.user_id = l.seller_id
           WHERE (%s::text IS NULL OR l.fabric_family = %s) AND (%s::text IS NULL OR l.condition = %s)
             AND (%s::text IS NULL OR l.status = %s)
           ORDER BY l.created_at DESC""",
        (fabric, fabric, condition, condition, status, status),
    ).fetchall()


@router.get("/lots/{code}")
def lot_history(code: str, user: CurrentUser = Depends(require_admin), conn=Depends(get_conn)):
    lot = conn.execute(
        """SELECT l.*, u.display_name AS seller_name, u.phone AS seller_phone, sp.category AS seller_category
           FROM material_lots l JOIN users u ON u.id = l.seller_id JOIN seller_profiles sp ON sp.user_id = l.seller_id
           WHERE l.code = %s""", (code,)).fetchone()
    if lot is None:
        raise not_found("Lot not found")
    allocations = conn.execute(
        """SELECT r.code AS request_code, a.allocated_g, a.score, a.explanation, a.status, a.reserved_until,
                  a.release_reason, a.created_at FROM allocations a JOIN material_requests r ON r.id = a.request_id
           WHERE a.lot_id = %s ORDER BY a.created_at""", (lot["id"],)).fetchall()
    events = conn.execute(
        """SELECT e.id, e.event_type, e.quantity_g, e.allocated_delta_g, e.reason, e.metadata, e.created_at,
                  u.username AS actor FROM inventory_events e LEFT JOIN users u ON u.id = e.actor_id
           WHERE e.lot_id = %s ORDER BY e.id""", (lot["id"],)).fetchall()
    return {"lot": {k: v for k, v in lot.items() if k not in ("id", "seller_id")},
            "allocations": allocations, "events": events}


@router.get("/requests")
def all_requests(status: str | None = None, user: CurrentUser = Depends(require_admin), conn=Depends(get_conn)):
    return conn.execute(
        """SELECT r.code, r.title, r.preferred_fabric, r.required_g, r.allocated_g, r.status, r.created_at, r.is_demo,
                  u.display_name AS maker_name, b.code AS batch_code, b.status AS batch_status
           FROM material_requests r JOIN users u ON u.id = r.maker_id
           LEFT JOIN collection_batches b ON b.request_id = r.id AND b.status <> 'cancelled'
           WHERE (%s::text IS NULL OR r.status = %s) ORDER BY r.created_at DESC""",
        (status, status),
    ).fetchall()


@router.get("/allocations")
def all_allocations(status: str | None = None, user: CurrentUser = Depends(require_admin), conn=Depends(get_conn)):
    rows = conn.execute(
        """SELECT a.allocated_g, a.score, a.explanation, a.status, a.reserved_until, a.release_reason, a.created_at,
                  r.code AS request_code, l.code AS lot_code, l.fabric_family, l.locality
           FROM allocations a JOIN material_requests r ON r.id = a.request_id JOIN material_lots l ON l.id = a.lot_id
           WHERE (%s::text IS NULL OR a.status = %s) ORDER BY a.created_at DESC""",
        (status, status),
    ).fetchall()
    failed = conn.execute(
        """SELECT entity_code AS request_code, details, created_at FROM audit_log
           WHERE action = 'allocation.insufficient' ORDER BY id DESC LIMIT 50""").fetchall()
    return {"allocations": rows, "insufficient_attempts": failed}


@router.get("/batches")
def all_batches(status: str | None = None, user: CurrentUser = Depends(require_admin), conn=Depends(get_conn)):
    from .batches import BATCH_LIST_SQL
    rows = conn.execute(BATCH_LIST_SQL + " WHERE (%s::text IS NULL OR b.status = %s) ORDER BY b.created_at DESC",
                        (status, status)).fetchall()
    discrepancies = conn.execute(
        """SELECT b.code AS batch_code, s.seq, l.code AS lot_code, s.planned_g, s.actual_g, s.received_g,
                  s.discrepancy_reason, s.receiving_discrepancy_reason, s.skip_reason, s.status
           FROM collection_stops s JOIN collection_batches b ON b.id = s.batch_id JOIN material_lots l ON l.id = s.lot_id
           WHERE s.discrepancy_reason IS NOT NULL OR s.receiving_discrepancy_reason IS NOT NULL OR s.status = 'skipped'
           ORDER BY b.created_at DESC, s.seq""").fetchall()
    return {"batches": rows, "discrepancies": discrepancies}


@router.post("/batches/{code}/assign")
def assign(code: str, body: AssignBody, user: CurrentUser = Depends(require_admin), conn=Depends(get_conn)):
    batch = load_batch(conn, code)
    result = assign_collector(conn, batch["id"], user, manual_user_id=body.collector_user_id)
    if body.collector_user_id is None and not result["assigned"]:
        raise conflict(result["note"])
    return result


@router.get("/map")
def network_map(user: CurrentUser = Depends(require_admin), conn=Depends(get_conn)):
    """Everything with a location: lots (by status), hubs and active collection batches."""
    lots = conn.execute(
        """SELECT l.code, l.fabric_family, l.colour, l.status, l.available_g, l.estimated_g, l.locality,
                  l.pickup_lat AS lat, l.pickup_lng AS lng, u.display_name AS seller_name, sp.category AS seller_category
           FROM material_lots l JOIN users u ON u.id = l.seller_id JOIN seller_profiles sp ON sp.user_id = l.seller_id
           WHERE l.status <> 'withdrawn' ORDER BY l.created_at""").fetchall()
    hubs = conn.execute(
        """SELECT h.name, h.locality, h.lat, h.lng, h.is_demo, o.name AS organisation_name, o.approval_status
           FROM hubs h JOIN organisations o ON o.id = h.organisation_id""").fetchall()
    collectors = conn.execute(
        """SELECT u.display_name, c.start_lat AS lat, c.start_lng AS lng, c.capacity_g, c.is_available
           FROM collectors c JOIN users u ON u.id = c.user_id""").fetchall()
    batches = conn.execute(
        """SELECT b.code, b.status, b.planned_g,
                  json_agg(json_build_object('seq', s.seq, 'lat', l.pickup_lat, 'lng', l.pickup_lng) ORDER BY s.seq) AS stops,
                  h.lat AS hub_lat, h.lng AS hub_lng
           FROM collection_batches b JOIN collection_stops s ON s.batch_id = b.id
           JOIN material_lots l ON l.id = s.lot_id JOIN hubs h ON h.id = b.hub_id
           WHERE b.status IN ('proposed','assigned','in_progress','collected')
           GROUP BY b.id, h.lat, h.lng""").fetchall()
    return {"lots": lots, "hubs": hubs, "collectors": collectors, "batches": batches}


@router.get("/pickup-candidates")
def pickup_candidates(user: CurrentUser = Depends(require_admin), conn=Depends(get_conn)):
    return {"lots": hub_stock.pickup_candidates(conn), "min_pickup_g": hub_stock.MIN_HUB_PICKUP_G}


@router.post("/pickups", status_code=201)
def activate_pickup(body: PickupBody, user: CurrentUser = Depends(require_admin), conn=Depends(get_conn)):
    return hub_stock.activate_pickup(conn, user, body.lot_codes, body.collector_user_id)


@router.get("/collectors")
def collectors(user: CurrentUser = Depends(require_admin), conn=Depends(get_conn)):
    return conn.execute(
        """SELECT c.user_id, u.display_name, u.username, u.status, c.capacity_g, c.max_stops, c.max_active_batches,
                  c.is_available, c.is_demo, o.name AS organisation_name, o.approval_status,
                  (SELECT count(*) FROM collection_batches b WHERE b.collector_id = c.user_id
                     AND b.status IN ('assigned','in_progress','collected'))::int AS active_batches
           FROM collectors c JOIN users u ON u.id = c.user_id JOIN organisations o ON o.id = c.organisation_id
           ORDER BY o.name, u.display_name""").fetchall()


@router.patch("/collectors/{user_id}")
def update_collector(user_id: str, body: CollectorUpdate, user: CurrentUser = Depends(require_admin),
                     conn=Depends(get_conn)):
    row = conn.execute(
        """UPDATE collectors SET is_available = COALESCE(%s, is_available), capacity_g = COALESCE(%s, capacity_g),
               max_stops = COALESCE(%s, max_stops) WHERE user_id = %s RETURNING user_id, is_available, capacity_g, max_stops""",
        (body.is_available, body.capacity_g, body.max_stops, _uuid(user_id)),
    ).fetchone()
    if row is None:
        raise not_found("Collector not found")
    audit(conn, user.id, "collector.updated", "user", str(user_id), body.model_dump(exclude_none=True))
    return row


@router.get("/processing")
def all_processing(user: CurrentUser = Depends(require_admin), conn=Depends(get_conn)):
    rows = conn.execute(
        """SELECT pb.code, pb.status, pb.input_g, pb.usable_g, pb.rejected_g, pb.loss_g, pb.verification_level,
                  pb.created_at, pb.completed_at, b.code AS batch_code, r.code AS request_code,
                  (pb.status <> 'completed' OR pb.input_g = pb.usable_g + pb.rejected_g + pb.loss_g) AS balanced
           FROM processing_batches pb JOIN collection_batches b ON b.id = pb.collection_batch_id
           JOIN material_requests r ON r.id = b.request_id ORDER BY pb.created_at DESC""").fetchall()
    rejections = conn.execute(
        """SELECT pb.code AS processing_code, l.code AS lot_code, pi.input_g, pi.rejected_g, pi.rejection_reasons
           FROM processing_inputs pi JOIN processing_batches pb ON pb.id = pi.processing_batch_id
           JOIN material_lots l ON l.id = pi.lot_id WHERE pi.rejected_g > 0 ORDER BY pb.created_at DESC""").fetchall()
    return {"processing": rows, "rejections": rejections}


@router.get("/products")
def all_products(user: CurrentUser = Depends(require_admin), conn=Depends(get_conn)):
    return conn.execute(
        """SELECT p.code, p.title, p.product_type, p.status, p.quantity, p.material_used_g, p.is_demo, p.created_at,
                  u.display_name AS maker_name, pb.code AS processing_code
           FROM products p JOIN users u ON u.id = p.maker_id JOIN processing_batches pb ON pb.id = p.processing_batch_id
           ORDER BY p.created_at DESC""").fetchall()


@router.post("/products/{code}/status")
def product_status(code: str, body: ProductStatusBody, user: CurrentUser = Depends(require_admin),
                   conn=Depends(get_conn)):
    return set_product_status(conn, user, code, body.status)


@router.get("/orders")
def all_orders(user: CurrentUser = Depends(require_admin), conn=Depends(get_conn)):
    return conn.execute(
        """SELECT o.code, o.status, o.payment_method, o.payment_status, o.total_inr, o.buyer_name, o.city,
                  o.pincode, o.created_at, o.paid_at, o.delivered_at, o.is_demo, o.razorpay_payment_id,
                  json_agg(json_build_object('title', p.title, 'quantity', oi.quantity,
                           'maker', COALESCE(mp.organisation_name, 'Independent maker'),
                           'shipped', oi.shipped_at IS NOT NULL,
                           'delivered', oi.delivered_at IS NOT NULL) ORDER BY p.title) AS items
           FROM orders o JOIN order_items oi ON oi.order_id = o.id JOIN products p ON p.id = oi.product_id
           LEFT JOIN maker_profiles mp ON mp.user_id = oi.maker_id
           GROUP BY o.id ORDER BY o.created_at DESC""").fetchall()


@router.get("/audit")
def audit_log(action: str | None = None, limit: int = 200, user: CurrentUser = Depends(require_admin),
              conn=Depends(get_conn)):
    return conn.execute(
        """SELECT a.id, a.action, a.entity_type, a.entity_code, a.details, a.created_at, u.username AS actor
           FROM audit_log a LEFT JOIN users u ON u.id = a.actor_id
           WHERE (%s::text IS NULL OR a.action LIKE %s || '%%') ORDER BY a.id DESC LIMIT %s""",
        (action, action, max(1, min(limit, 1000))),
    ).fetchall()


@router.get("/reconciliation")
def reconciliation(user: CurrentUser = Depends(require_admin), conn=Depends(get_conn)):
    return inventory_reconciliation(conn)


@router.post("/reservations/expire")
def expire(user: CurrentUser = Depends(require_admin), conn=Depends(get_conn)):
    return {"expired": expire_stale_reservations(conn)}


@router.post("/demo/reset")
def demo_reset(body: ResetBody, user: CurrentUser = Depends(require_admin), conn: psycopg.Connection = Depends(get_conn)):
    if not settings.demo_mode:
        raise forbidden("Demo reset is disabled because DEMO_MODE is off")
    from ..seed import reset_and_seed
    summary = reset_and_seed(conn)
    return {"reset": True, **summary}
