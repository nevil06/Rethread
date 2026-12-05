-- Online payment through Razorpay (test mode), delivery tracking and a private buyer key.
-- Idempotent so it can also be applied to an existing database:
--   docker compose exec -T db psql -U rethread -d rethread < db/init/008_razorpay.sql

ALTER TABLE orders ADD COLUMN IF NOT EXISTS razorpay_order_id   text UNIQUE;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS razorpay_payment_id text UNIQUE;
-- Held only by the browser that placed the order; unlocks the delivery address on the confirmation page.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS access_key text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivered_at timestamptz;

ALTER TABLE order_items ADD COLUMN IF NOT EXISTS delivered_at timestamptz;
ALTER TABLE order_items DROP CONSTRAINT IF EXISTS order_items_delivered_after_shipped;
ALTER TABLE order_items ADD CONSTRAINT order_items_delivered_after_shipped
  CHECK (delivered_at IS NULL OR shipped_at IS NOT NULL);
