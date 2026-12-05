import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Button, Card, ChipSelect, DataTable, DemoBadge, ErrorState, Field, Input, KeyValue, LoadingState, Notice, PageHeader, Select, StatusBadge, Textarea, VerificationBadge, cx } from "../../components/ui";
import { WeightFlow } from "../../components/WeightBar";
import { api } from "../../lib/api";
import { useAction, useGet } from "../../lib/query";
import { FABRICS, REJECTION_REASONS, dateTime, exactGrams, label } from "../../lib/format";
import { tr } from "../../lib/i18n";

interface Row { input_id: string; usable_g: string; rejected_g: string; loss_g: string; rejection_reasons: string[]; verified_fabric: string }

const int = (s: string) => (s.trim() === "" ? NaN : Number(s));

function balance(input: number, r: Row) {
  const u = int(r.usable_g), rej = int(r.rejected_g), l = int(r.loss_g);
  const ok = [u, rej, l].every((x) => Number.isInteger(x) && x >= 0);
  return { ok: ok && u + rej + l === input, sum: ok ? u + rej + l : NaN, reasonMissing: ok && rej > 0 && r.rejection_reasons.length === 0 };
}

function InputEditor({ input, row, onChange }: { input: any; row: Row; onChange: (r: Row) => void }) {
  const b = balance(input.input_g, row);
  const set = (k: keyof Row, v: any) => onChange({ ...row, [k]: v });
  const autoLoss = () => {
    const u = int(row.usable_g), rej = int(row.rejected_g);
    if (Number.isInteger(u) && Number.isInteger(rej)) set("loss_g", String(Math.max(0, input.input_g - u - rej)));
  };
  return (
    <div className="rounded-lg border border-sand-200 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-medium">Source {input.seq}: {label(input.seller_category)}, {input.locality}</div>
          <div className="text-xs text-charcoal-500"><span className="font-mono">{input.lot_code}</span> · declared {label(input.declared_fabric)} · {label(input.colour)} · {label(input.format)}</div>
        </div>
        <div className="text-right text-sm">Input (received at hub) <div className="text-lg font-semibold">{exactGrams(input.input_g)}</div></div>
      </div>
      <div className="mt-1 text-xs text-charcoal-500">Hub inspection: {label(input.received_condition)}{input.inspection_notes ? ` · ${input.inspection_notes}` : ""}</div>
      <div className="mt-3 grid gap-3 sm:grid-cols-4">
        <Field label="Usable (g)"><Input type="number" min={0} value={row.usable_g} onChange={(e) => set("usable_g", e.target.value)} onBlur={autoLoss} /></Field>
        <Field label="Rejected (g)"><Input type="number" min={0} value={row.rejected_g} onChange={(e) => set("rejected_g", e.target.value)} onBlur={autoLoss} /></Field>
        <Field label="Loss (g)" hint="Trim, dust, moisture"><Input type="number" min={0} value={row.loss_g} onChange={(e) => set("loss_g", e.target.value)} /></Field>
        <Field label="Verified fabric"><Select options={FABRICS} value={row.verified_fabric} onChange={(e) => set("verified_fabric", e.target.value)} /></Field>
      </div>
      <div className="mt-3">
        <Field label="Rejection reasons" error={b.reasonMissing ? "Rejected material needs at least one reason" : undefined}>
          <ChipSelect options={REJECTION_REASONS} value={row.rejection_reasons} onChange={(v) => set("rejection_reasons", v)} />
        </Field>
      </div>
      <div className={cx("mt-3 rounded-md px-3 py-2 text-sm", b.ok ? "bg-forest-50 text-forest-800" : "bg-clay-100 text-clay-600")}>
        Mass balance: {Number.isNaN(b.sum) ? "enter whole grams" : `${exactGrams(b.sum)} of ${exactGrams(input.input_g)}`} {b.ok ? "✓ balanced" : "✗ usable + rejected + loss must equal input"}
      </div>
    </div>
  );
}

function CompletionForm({ code, inputs }: { code: string; inputs: any[] }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [notes, setNotes] = useState("");
  useEffect(() => {
    setRows(inputs.map((i) => ({ input_id: i.id, usable_g: String(i.input_g), rejected_g: "0", loss_g: "0", rejection_reasons: [], verified_fabric: i.declared_fabric })));
  }, [inputs]);
  const complete = useAction(() => api.post(`/api/processing/${code}/complete`, {
    notes: notes || null,
    inputs: rows.map((r) => ({ input_id: r.input_id, usable_g: Number(r.usable_g), rejected_g: Number(r.rejected_g), loss_g: Number(r.loss_g), rejection_reasons: r.rejection_reasons, verified_fabric: r.verified_fabric })),
  }), { success: (r: any) => `Processing completed: ${exactGrams(r.usable_g)} usable. Request ${label(r.request_status).toLowerCase()}.` });
  const allOk = rows.length === inputs.length && rows.every((r, i) => { const b = balance(inputs[i].input_g, r); return b.ok && !b.reasonMissing; });
  return (
    <Card title="Record processing" subtitle="Enter usable, rejected and lost grams for every source. Upgrades material to processor verified.">
      <div className="space-y-4">
        {rows.map((r, i) => <InputEditor key={r.input_id} input={inputs[i]} row={r} onChange={(nr) => setRows(rows.map((x, j) => (j === i ? nr : x)))} />)}
        <Field label="Processing notes"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <Button disabled={!allOk} loading={complete.isPending} onClick={() => window.confirm(tr("Complete processing? Completed records can only be changed by a reasoned correction.")) && complete.mutate()}>
          Complete processing
        </Button>
      </div>
    </Card>
  );
}

function CorrectionForm({ code, inputs }: { code: string; inputs: any[] }) {
  const [inputId, setInputId] = useState(inputs[0]?.id ?? "");
  const current = inputs.find((i) => i.id === inputId);
  const [row, setRow] = useState<Row | null>(null);
  const [reason, setReason] = useState("");
  useEffect(() => {
    if (current) setRow({ input_id: current.id, usable_g: String(current.usable_g), rejected_g: String(current.rejected_g), loss_g: String(current.loss_g), rejection_reasons: current.rejection_reasons, verified_fabric: current.verified_fabric ?? current.declared_fabric });
  }, [current]);
  const correct = useAction(() => api.post(`/api/processing/${code}/corrections`, {
    input_id: inputId, usable_g: Number(row!.usable_g), rejected_g: Number(row!.rejected_g), loss_g: Number(row!.loss_g),
    rejection_reasons: row!.rejection_reasons, verified_fabric: row!.verified_fabric, reason,
  }), { success: "Correction recorded as a new ledger event" });
  if (!current || !row) return null;
  const b = balance(current.input_g, row);
  return (
    <Card title="Submit a correction" subtitle="The original record is preserved; the change and its reason are appended to the ledger.">
      <div className="space-y-3">
        <Field label="Source"><select className="block w-full rounded-lg border border-sand-300 px-3 py-2 text-sm" value={inputId} onChange={(e) => setInputId(e.target.value)}>
          {inputs.map((i) => <option key={i.id} value={i.id}>Source {i.seq} · {i.lot_code}</option>)}
        </select></Field>
        <InputEditor input={current} row={row} onChange={setRow} />
        <Field label="Reason for correction" required><Input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <Button variant="secondary" disabled={!b.ok || b.reasonMissing || reason.trim().length < 3} loading={correct.isPending} onClick={() => correct.mutate()}>Record correction</Button>
      </div>
    </Card>
  );
}

export default function ProcessingDetail() {
  const { code = "" } = useParams();
  const q = useGet<any>(`/api/processing/${code}`);
  const start = useAction(() => api.post(`/api/processing/${code}/start`), { success: "Processing started" });
  if (q.isLoading) return <LoadingState />;
  if (q.error) return <ErrorState error={q.error} />;
  const p = q.data;
  return (
    <div className="space-y-6">
      <PageHeader title={<span>Processing <span className="font-mono">{p.code}</span></span>}
        subtitle={<span className="flex flex-wrap items-center gap-2"><StatusBadge status={p.status} /><VerificationBadge level={p.verification_level} /> From batch {p.collection.code} · {p.collection.request_title}</span>}
        actions={p.status === "pending" && <Button loading={start.isPending} onClick={() => start.mutate()}>Start inspection</Button>} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Summary">
          <KeyValue items={[
            ["Hub", <span>{p.collection.hub_name} <DemoBadge show={p.collection.hub_is_demo} text="Demo hub" /></span>],
            ["Request needs", exactGrams(p.collection.required_g)], ["Input (received)", exactGrams(p.input_g)],
            ["Started", dateTime(p.started_at)], ["Completed", dateTime(p.completed_at)],
            ["Used by products", exactGrams(p.material_used_by_products_g)], ["Notes", p.notes ?? "—"],
          ]} />
        </Card>
        <Card title="Mass balance" className="lg:col-span-2" subtitle="input = usable + rejected + loss (enforced by the database)">
          <WeightFlow stages={[
            { label: "Input", g: p.input_g }, { label: "Usable", g: p.usable_g },
            { label: "Rejected", g: p.rejected_g, tone: "orange" }, { label: "Loss", g: p.loss_g, tone: "grey" },
          ]} />
        </Card>
      </div>
      <Card title="Inputs">
        <DataTable rows={p.inputs} rowKey={(i) => i.id} columns={[
          { key: "seq", header: "#" },
          { key: "lot_code", header: "Lot", render: (i) => <span className="font-mono text-xs">{i.lot_code}</span> },
          { key: "source", header: "Source", render: (i) => `${label(i.seller_category)}, ${i.locality}` },
          { key: "declared_fabric", header: "Declared → verified", render: (i) => `${label(i.declared_fabric)} → ${i.verified_fabric ? label(i.verified_fabric) : "?"}` },
          { key: "planned_g", header: "Allocated", render: (i) => exactGrams(i.planned_g) },
          { key: "actual_g", header: "Collected", render: (i) => exactGrams(i.actual_g) },
          { key: "received_g", header: "Received", render: (i) => exactGrams(i.received_g) },
          { key: "usable_g", header: "Usable", render: (i) => exactGrams(i.usable_g) },
          { key: "rejected_g", header: "Rejected", render: (i) => <span>{exactGrams(i.rejected_g)} {i.rejection_reasons.length > 0 && <span className="text-xs text-charcoal-500">({i.rejection_reasons.map(label).join(", ")})</span>}</span> },
          { key: "loss_g", header: "Loss", render: (i) => exactGrams(i.loss_g) },
          { key: "verification", header: "Lot verification", render: (i) => <VerificationBadge level={i.verification} /> },
        ]} />
      </Card>
      {p.status !== "completed" ? (
        p.status === "pending" ? <Notice>Start inspection to record results. You may also complete directly.</Notice> : null
      ) : null}
      {p.status !== "completed" && <CompletionForm code={p.code} inputs={p.inputs} />}
      {p.status === "completed" && <CorrectionForm code={p.code} inputs={p.inputs} />}
      {p.corrections.length > 0 && (
        <Card title="Correction history">
          <DataTable rows={p.corrections} columns={[
            { key: "created_at", header: "When", render: (c) => dateTime(c.created_at) },
            { key: "lot_code", header: "Lot", render: (c) => <span className="font-mono text-xs">{c.lot_code}</span> },
            { key: "reason", header: "Reason" },
            { key: "before", header: "Before", render: (c) => <code className="text-xs">{JSON.stringify(c.metadata.before)}</code> },
            { key: "after", header: "After", render: (c) => <code className="text-xs">{JSON.stringify(c.metadata.after)}</code> },
          ]} />
        </Card>
      )}
    </div>
  );
}
