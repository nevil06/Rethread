import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Button, ButtonLink, Card, DataTable, DemoBadge, ErrorState, KeyValue, LoadingState, Notice, PageHeader, StatusBadge, Swatch, VerificationBadge, cx } from "../../components/ui";
import { ProgressBar, WeightFlow } from "../../components/WeightBar";
import { RequestJourney, StopsReconciliation } from "../../components/Journey";
import { api } from "../../lib/api";
import { useAction, useGet } from "../../lib/query";
import { dateOnly, dateTime, exactGrams, grams, label, rupees } from "../../lib/format";
import { tr } from "../../lib/i18n";

function ScoreBar({ score }: { score: number }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-20 overflow-hidden rounded-full bg-sand-100">
        <div className={cx("h-full", score >= 80 ? "bg-forest-500" : score >= 60 ? "bg-sky-500" : "bg-clay-400")} style={{ width: `${score}%` }} />
      </div>
      <span className="w-8 text-sm font-semibold tabular-nums">{score}</span>
    </div>
  );
}

function Matches({ code, status, onAllocated }: { code: string; status: string; onAllocated: (r: any) => void }) {
  const q = useGet<any>(`/api/requests/${code}/matches`);
  const allocate = useAction(() => api.post(`/api/requests/${code}/allocate`), {
    success: (r: any) => r.new_allocations.length ? `Reserved ${exactGrams(r.allocated_g)} from ${r.new_allocations.length} lot(s)` : "No additional material could be reserved",
    onSuccess: onAllocated,
  });
  const partial = useAction(() => api.post(`/api/requests/${code}/schedule`), { success: "Collection scheduled with the reserved material", onSuccess: (r) => onAllocated({ collection: r }) });
  if (q.isLoading) return <Card title="Smart matching"><LoadingState text="Scoring available lots…" /></Card>;
  if (q.error) return <Card title="Smart matching"><ErrorState error={q.error} /></Card>;
  const m = q.data;
  return (
    <Card title="Smart matching" subtitle={m.method}
      actions={<>
        {status === "partially_matched" && <Button variant="secondary" loading={partial.isPending} onClick={() => partial.mutate()}>Proceed with partial collection</Button>}
        <Button loading={allocate.isPending} disabled={!m.plannable_g} onClick={() => allocate.mutate()}>
          {status === "partially_matched" ? "Search again & reserve more" : `Reserve ${grams(m.plannable_g)} & schedule collection`}
        </Button>
      </>}>
      <div className="mb-4 flex flex-wrap gap-2 text-xs text-charcoal-600">
        <span className="font-medium">Score weights:</span>
        {Object.entries(m.weights).map(([k, v]) => <span key={k} className="rounded bg-sand-100 px-2 py-0.5">{label(k)} {String(v)}%</span>)}
      </div>
      {m.shortfall_g > 0 && <div className="mb-4"><Notice tone="warn">Compatible stock covers {exactGrams(m.plannable_g)} of the {exactGrams(m.remaining_g)} still needed (shortfall {exactGrams(m.shortfall_g)}). You can reserve what is available and wait for more listings, or proceed with a partial collection.</Notice></div>}
      <DataTable rows={m.matches} rowKey={(r) => r.lot_code} empty="No compatible lots right now" columns={[
        { key: "score", header: "Score", render: (r) => <ScoreBar score={r.score} /> },
        { key: "lot", header: "Lot", render: (r) => (
          <div><div className="font-mono text-xs">{r.lot_code}</div>
            <div className="text-xs text-charcoal-500">{label(r.seller_category)}, {r.locality}</div>
            <DemoBadge show={r.is_demo} text="Demo" /></div>) },
        { key: "material", header: "Material", render: (r) => (
          <div><div>{label(r.fabric_family)} · {label(r.format)}</div><div className="text-xs text-charcoal-500"><Swatch colour={r.colour} /> · {label(r.condition)}</div><VerificationBadge level={r.verification} /></div>) },
        { key: "available_g", header: "Available", render: (r) => exactGrams(r.available_g) },
        { key: "planned_g", header: "Would take", render: (r) => r.planned_g ? <span className="font-semibold text-forest-700">{exactGrams(r.planned_g)}</span> : <span className="text-charcoal-400">not needed</span> },
        { key: "explanation", header: "Why", className: "max-w-md", render: (r) => <span className="text-xs text-charcoal-700">{r.explanation}</span> },
      ]} />
      {m.excluded_count > 0 && (
        <div className="mt-4 text-xs text-charcoal-500">
          <span className="font-medium">{m.excluded_count} lots excluded:</span>{" "}
          {m.excluded_summary.map((e: any) => `${e.reason} (${e.count})`).join(" · ")}
        </div>
      )}
    </Card>
  );
}

export default function RequestDetails() {
  const { code = "" } = useParams();
  const q = useGet<any>(`/api/requests/${code}`);
  const [lastResult, setLastResult] = useState<any>(null);
  const cancel = useAction(() => api.post(`/api/requests/${code}/cancel`), { success: "Request cancelled and reservations released" });
  if (q.isLoading) return <LoadingState />;
  if (q.error) return <ErrorState error={q.error} />;
  const { request: r, allocations, batch, products, sufficiency_threshold_g, pricing } = q.data;
  const cancellable = ["open", "partially_matched", "reserved", "collection_scheduled"].includes(r.status);
  const matching = ["open", "partially_matched"].includes(r.status);
  const coll = lastResult?.collection;

  return (
    <div className="space-y-6">
      <PageHeader title={r.title}
        subtitle={<span className="flex flex-wrap items-center gap-2"><span className="font-mono">{r.code}</span><StatusBadge status={r.status} /><DemoBadge show={r.is_demo} /></span>}
        actions={cancellable && <Button variant="secondary" loading={cancel.isPending}
          onClick={() => window.confirm(tr("Cancel this request? All reserved material will be released back to sellers.")) && cancel.mutate()}>Cancel request</Button>} />
      <RequestJourney status={r.status} />

      {coll && (
        <Notice tone={coll.error ? "warn" : "success"}>
          {coll.error ? <>Material is reserved, but the collection could not be scheduled yet: {coll.error}</> : <>
            Collection batch <span className="font-mono font-semibold">{coll.batch_code}</span> generated with {coll.stops} pickup stops ({exactGrams(coll.planned_g)}) to {coll.hub}.{" "}
            {coll.assignment?.assigned ? <>Collector assigned automatically: {coll.assignment.note}</> : <>No suitable collector was free; an admin has been alerted to assign one.</>}
          </>}
        </Notice>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Requirement" className="lg:col-span-2">
          <ProgressBar value={r.allocated_g} total={r.required_g} threshold={sufficiency_threshold_g} />
          <div className="mt-5">
            <KeyValue items={[
              ["Intended use", r.intended_use], ["Preferred fabric", label(r.preferred_fabric)],
              ["Substitutes", r.substitute_fabrics.map(label).join(", ") || "None"],
              ["Preferred colours", r.preferred_colours.map(label).join(", ") || "Any"],
              ["Rejected colours", r.rejected_colours.map(label).join(", ") || "None"],
              ["Preferred formats", r.preferred_formats.map(label).join(", ") || "Any"],
              ["Acceptable conditions", r.acceptable_conditions.map(label).join(", ")],
              ["Tolerance", `${r.tolerance_pct}% (satisfied at ${exactGrams(sufficiency_threshold_g)})`],
              ["Minimum piece size", r.min_dimension_cm ? `${r.min_dimension_cm} cm` : "—"], ["Deadline", dateOnly(r.deadline)],
            ]} />
          </div>
        </Card>
        <Card title="Allocation review">
          <KeyValue items={[
            ["Requested", exactGrams(r.required_g)], ["Matched & reserved", exactGrams(r.allocated_g)],
            ["Remaining", exactGrams(Math.max(0, r.required_g - r.allocated_g))],
            ["Sources", allocations.filter((a: any) => a.status !== "released" && a.status !== "expired").length],
            ["Estimated cost", <span key="cost" className="font-semibold">up to {rupees(pricing.estimated_max_inr)}</span>],
          ]} />
          <p className="mt-3 text-xs text-charcoal-500">{rupees(pricing.price_inr_per_kg)}/kg. {pricing.note} {rupees(pricing.supplier_inr_per_kg)} of every kg goes to the household or tailor who supplied it. <Link to="/impact" className="underline">See the split</Link></p>
          <p className="mt-4 text-xs text-charcoal-500">The server decides and reserves the allocation inside a database transaction. Reservations hold for 48 hours until a collection is scheduled.</p>
        </Card>
      </div>

      {matching && <Matches code={code} status={r.status} onAllocated={setLastResult} />}

      {allocations.length > 0 && (
        <Card title="Lot contributions" subtitle="Supplier identity and address stay private; only category and locality are shown.">
          <DataTable rows={allocations} columns={[
            { key: "lot_code", header: "Lot", render: (a) => <span className="font-mono text-xs">{a.lot_code}</span> },
            { key: "source", header: "Source", render: (a) => `${label(a.seller_category)}, ${a.locality}` },
            { key: "material", header: "Material", render: (a) => <span>{label(a.fabric_family)} · <Swatch colour={a.colour} /></span> },
            { key: "allocated_g", header: "Allocated", render: (a) => <span className="font-semibold">{exactGrams(a.allocated_g)}</span> },
            { key: "score", header: "Score" },
            { key: "status", header: "Status", render: (a) => <StatusBadge status={a.status} /> },
            { key: "explanation", header: "Explanation", className: "max-w-md", render: (a) => <span className="text-xs">{a.release_reason ? `Released: ${a.release_reason}` : a.explanation}</span> },
          ]} />
        </Card>
      )}

      {batch && (
        <Card title={<span>Collection tracking · <span className="font-mono">{batch.code}</span></span>}
          subtitle={<span className="flex flex-wrap items-center gap-2"><StatusBadge status={batch.status} /> Hub: {batch.hub.name} <DemoBadge show={batch.hub.is_demo} text="Demo hub" />
            · Collector: {batch.collector ? batch.collector.display_name : "awaiting assignment"}</span>}
          actions={<Link to={`/batches/${batch.code}`} className="text-sm text-forest-700 underline">Batch status page</Link>}>
          <WeightFlow stages={[
            { label: "Allocated", g: batch.totals.planned_g },
            { label: "Collected", g: batch.totals.collected_g },
            { label: "Received at hub", g: batch.totals.received_g },
            { label: "Usable", g: batch.totals.usable_g },
            { label: "Rejected", g: batch.totals.rejected_g, tone: "orange" },
          ]} />
          <div className="mt-6"><StopsReconciliation stops={batch.stops} /></div>
          {batch.processing && (
            <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
              Processing <span className="font-mono">{batch.processing.code}</span> <StatusBadge status={batch.processing.status} />
              {batch.processing.status === "completed" && <ButtonLink to={`/maker/products?processing=${batch.processing.code}`}>Create product from this material</ButtonLink>}
            </div>
          )}
          <p className="mt-3 text-xs text-charcoal-500">Scheduled {dateTime(batch.created_at)}. Exact pickup locations are visible only to the assigned collector and hub staff.</p>
        </Card>
      )}

      {products.length > 0 && (
        <Card title="Products made from this material">
          <ul className="space-y-1 text-sm">
            {products.map((p: any) => <li key={p.code}><Link to={`/p/${p.code}`} className="font-medium text-forest-700 underline">{p.title}</Link> <span className="font-mono text-xs">{p.code}</span> <StatusBadge status={p.status} /></li>)}
          </ul>
        </Card>
      )}
    </div>
  );
}
