import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Button, Card, DemoBadge, ErrorState, Field, Input, KeyValue, LoadingState, Notice, PageHeader, Select, StatusBadge, Textarea, VerificationBadge } from "../../components/ui";
import { MapView } from "../../components/MapView";
import { QrCard } from "../../components/QrCard";
import { WeightFlow } from "../../components/WeightBar";
import { StopsReconciliation } from "../../components/Journey";
import { api, uploadUrl } from "../../lib/api";
import { useAction, useGet } from "../../lib/query";
import { CONDITIONS, dateTime, exactGrams, km, label } from "../../lib/format";
import { tr } from "../../lib/i18n";

const needsReason = (a: number, b: number) => b > 0 && Math.abs(a - b) > b * 0.05;

function PickupActions({ code, stop }: { code: string; stop: any }) {
  const base = `/api/batches/${code}/stops/${stop.id}`;
  const [actual, setActual] = useState(String(stop.planned_g));
  const [cond, setCond] = useState(stop.declared_condition === "unknown" ? "clean_dry" : stop.declared_condition);
  const [reason, setReason] = useState("");
  const [skipReason, setSkipReason] = useState("");
  const arrive = useAction(() => api.post(`${base}/arrive`), { success: `Arrived at stop ${stop.seq}` });
  const collect = useAction(() => api.post(`${base}/collect`, { actual_g: Number(actual), observed_condition: cond, discrepancy_reason: reason || null }),
    { success: `Stop ${stop.seq} collected` });
  const skip = useAction(() => api.post(`${base}/skip`, { reason: skipReason }), { success: `Stop ${stop.seq} skipped; reservation released` });
  const n = Number(actual);
  const reasonNeeded = Number.isInteger(n) && needsReason(n, stop.planned_g);
  return (
    <div className="mt-4 space-y-3 rounded-lg border border-forest-200 bg-forest-50/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-medium">Pickup confirmation</div>
        {stop.status === "pending" && <Button variant="secondary" loading={arrive.isPending} onClick={() => arrive.mutate()}>Mark arrived</Button>}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Actual weight (g)" required hint={`Planned ${exactGrams(stop.planned_g)}`}>
          <Input type="number" min={1} step={1} value={actual} onChange={(e) => setActual(e.target.value)} />
        </Field>
        <Field label="Observed condition" required><Select options={CONDITIONS} value={cond} onChange={(e) => setCond(e.target.value)} /></Field>
        <Field label={`Discrepancy reason${reasonNeeded ? " (required, >5% difference)" : ""}`}>
          <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={reasonNeeded ? "Why is it different?" : "Optional"} />
        </Field>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <Button loading={collect.isPending} disabled={!Number.isInteger(n) || n < 1 || (reasonNeeded && !reason.trim())} onClick={() => collect.mutate()}>Confirm collected</Button>
        <div className="flex flex-1 items-end gap-2">
          <div className="flex-1"><Input aria-label="Skip reason" placeholder="Skip reason (e.g. supplier not home)" value={skipReason} onChange={(e) => setSkipReason(e.target.value)} /></div>
          <Button variant="secondary" disabled={skipReason.trim().length < 3} loading={skip.isPending}
            onClick={() => window.confirm(tr("Skip this stop? Its reservation will be released back to the seller.")) && skip.mutate()}>Skip stop</Button>
        </div>
      </div>
    </div>
  );
}

function ReceiveActions({ code, stop }: { code: string; stop: any }) {
  const [received, setReceived] = useState(String(stop.actual_g));
  const [cond, setCond] = useState(stop.observed_condition ?? "clean_dry");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const receive = useAction(() => api.post(`/api/batches/${code}/stops/${stop.id}/receive`,
    { received_g: Number(received), received_condition: cond, discrepancy_reason: reason || null, inspection_notes: notes || null }),
  { success: `Hub receipt recorded for stop ${stop.seq}` });
  const n = Number(received);
  const reasonNeeded = Number.isInteger(n) && needsReason(n, stop.actual_g);
  return (
    <div className="mt-4 space-y-3 rounded-lg border border-sky-200 bg-sky-50/50 p-4">
      <div className="text-sm font-medium">Hub receiving and inspection</div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Received weight (g)" required hint={`Collected ${exactGrams(stop.actual_g)}`}>
          <Input type="number" min={0} step={1} value={received} onChange={(e) => setReceived(e.target.value)} />
        </Field>
        <Field label="Condition on inspection" required><Select options={CONDITIONS} value={cond} onChange={(e) => setCond(e.target.value)} /></Field>
        <Field label={`Discrepancy reason${reasonNeeded ? " (required)" : ""}`}><Input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </div>
      <Field label="Inspection notes"><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      <Button loading={receive.isPending} disabled={!Number.isInteger(n) || n < 0 || (reasonNeeded && !reason.trim())} onClick={() => receive.mutate()}>Confirm received</Button>
    </div>
  );
}

function EvidenceUpload({ code, stop }: { code: string; stop: any }) {
  const up = useAction((f: File) => api.upload(`/api/batches/${code}/stops/${stop.id}/evidence`, f), { success: "Evidence photo saved" });
  return (
    <label className="text-xs font-medium text-forest-700 underline">
      {stop.evidence_photo ? "Replace evidence photo" : "Upload evidence photo"}
      <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => e.target.files?.[0] && up.mutate(e.target.files[0])} />
    </label>
  );
}

export default function BatchDetails() {
  const { code = "" } = useParams();
  const q = useGet<any>(`/api/batches/${code}`);
  const finalize = useAction(() => api.post(`/api/batches/${code}/finalize-receiving`),
    { success: (r: any) => `Receiving finalised. Processing batch ${r.processing_code} created.` });
  if (q.isLoading) return <LoadingState />;
  if (q.error) return <ErrorState error={q.error} />;
  const b = q.data;
  const pickupOpen = ["assigned", "in_progress"].includes(b.status);
  const receiveOpen = ["in_progress", "collected"].includes(b.status);
  const allReceived = b.totals.stops_collected > 0 && b.totals.stops_received === b.totals.stops_collected;

  return (
    <div className="space-y-6">
      <PageHeader title={<span>Collection batch <span className="font-mono">{b.code}</span></span>}
        subtitle={<span className="flex flex-wrap items-center gap-2"><StatusBadge status={b.status} /> For request {b.request.title} ({exactGrams(b.request.required_g)})</span>}
        actions={b.permissions?.can_receive && b.status === "collected" && (
          <Button disabled={!allReceived} loading={finalize.isPending}
            onClick={() => window.confirm(tr("Finalise hub receiving? Weights become the processing input and cannot be edited.")) && finalize.mutate()}>
            Finalise receiving → processing
          </Button>)} />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Batch" className="lg:col-span-1">
          <KeyValue items={[
            ["Hub", <span>{b.hub.name} <DemoBadge show={b.hub.is_demo} text="Demo hub" /></span>],
            ["Collector", b.collector ? <span>{b.collector.display_name} <DemoBadge show={b.collector.is_demo} text="Demo collector" /></span> : <span className="text-clay-600">Not assigned</span>],
            ["Planned weight", exactGrams(b.planned_g)],
            ["Stops", `${b.totals.stops_collected} collected · ${b.totals.stops_skipped} skipped · ${b.totals.stops_total} total`],
            ["Created", dateTime(b.created_at)], ["Assigned", dateTime(b.assigned_at)],
            ["Collected", dateTime(b.collected_at)], ["Received", dateTime(b.received_at)],
          ]} />
          {b.assignment_note && <div className="mt-4"><Notice tone={b.status === "proposed" ? "warn" : "info"}>{b.assignment_note}</Notice></div>}
          {b.processing && <p className="mt-4 text-sm">Processing: <Link className="font-mono text-forest-700 underline" to={`/processor/${b.processing.code}`}>{b.processing.code}</Link> <StatusBadge status={b.processing.status} /></p>}
        </Card>
        <Card title="Weights" className="lg:col-span-2" subtitle="Each stage is recorded separately; supplier estimates are never overwritten.">
          <WeightFlow stages={[
            { label: "Allocated", g: b.totals.planned_g }, { label: "Collected", g: b.totals.collected_g },
            { label: "Received at hub", g: b.totals.received_g }, { label: "Usable", g: b.totals.usable_g },
            { label: "Rejected", g: b.totals.rejected_g, tone: "orange" }, { label: "Loss", g: b.totals.loss_g, tone: "grey" },
          ]} />
        </Card>
      </div>

      {b.can_view_private && b.route && (
        <Card title="Map and route" actions={<details className="relative"><summary className="cursor-pointer list-none rounded-xl border border-sand-300 bg-white px-3 py-1.5 text-sm text-charcoal-700 hover:border-forest-300">Open on phone</summary>
          <div className="absolute right-0 z-[600] mt-2 w-64"><QrCard code={b.code} path={`/batches/${b.code}`} title="Collection batch" caption="Scan to open this batch on the collector's phone (sign-in required)" /></div></details>}>
          <MapView hub={{ lat: b.hub.lat, lng: b.hub.lng, name: b.hub.name }} start={b.route.start} legs={b.route.legs_m}
            routeLabel={b.route.label} totalM={b.route.total_m}
            stops={b.stops.map((s: any) => ({ seq: s.seq, lat: s.pickup_lat, lng: s.pickup_lng, planned_g: s.planned_g, status: s.status, title: `${s.seller_name} · ${s.locality}` }))} />
        </Card>
      )}

      {b.can_view_private ? (
        <div className="space-y-4">
          {b.stops.map((s: any) => (
            <Card key={s.id} title={<span className="flex flex-wrap items-center gap-2">Stop {s.seq}: {s.seller_name} <StatusBadge status={s.status} /> <DemoBadge show={s.lot_is_demo} text="Demo" /></span>}
              subtitle={`${label(s.seller_category)} · ${s.locality} · lot ${s.lot_code}`}
              actions={b.permissions?.can_pickup && <EvidenceUpload code={b.code} stop={s} />}>
              <div className="grid gap-6 md:grid-cols-2">
                <KeyValue items={[
                  ["Pickup address", s.pickup_address], ["Phone", s.seller_phone ? <a className="underline" href={`tel:${s.seller_phone}`}>{s.seller_phone}</a> : "—"],
                  ["Availability", s.pickup_availability ?? "—"], ["Seller notes", s.lot_notes ?? "—"],
                ]} />
                <KeyValue items={[
                  ["Material", `${label(s.fabric_family)} · ${label(s.colour)} · ${label(s.format)}`],
                  ["Declared condition", label(s.declared_condition)], ["Verification", <VerificationBadge level={s.verification} />],
                  ["Supplier estimate", exactGrams(s.estimated_g)], ["Allocated (to collect)", <strong>{exactGrams(s.planned_g)}</strong>],
                  ["Collected", s.actual_g ? `${exactGrams(s.actual_g)} · ${label(s.observed_condition)}` : "—"],
                  ["Received at hub", s.received_g != null ? `${exactGrams(s.received_g)} · ${label(s.received_condition)}` : "—"],
                  ["Notes", [s.discrepancy_reason, s.receiving_discrepancy_reason, s.inspection_notes, s.skip_reason].filter(Boolean).join(" · ") || "—"],
                ]} />
              </div>
              {s.evidence_photo && <img src={uploadUrl(s.evidence_photo)} alt="Pickup evidence" className="mt-3 h-32 rounded-lg object-cover" />}
              {b.permissions?.can_pickup && pickupOpen && ["pending", "arrived"].includes(s.status) && <PickupActions code={b.code} stop={s} />}
              {b.permissions?.can_receive && receiveOpen && s.status === "collected" && s.received_g == null && <ReceiveActions code={b.code} stop={s} />}
            </Card>
          ))}
          <Card title="Weight reconciliation"><StopsReconciliation stops={b.stops} showPrivate /></Card>
          {b.route && <p className="text-xs text-charcoal-500">Total suggested route ≈ {km(b.route.total_m)}. {b.route.note}</p>}
        </div>
      ) : (
        <Card title="Pickup progress" subtitle="Exact pickup locations are private to the collector and hub staff.">
          <StopsReconciliation stops={b.stops} />
        </Card>
      )}
    </div>
  );
}
