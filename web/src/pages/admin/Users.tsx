import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Button, Card, DataTable, DemoBadge, ErrorState, Input, LoadingState, PageHeader, Select, StatusBadge } from "../../components/ui";
import { api } from "../../lib/api";
import { useAction, useGet } from "../../lib/query";
import { dateOnly, label } from "../../lib/format";
import { tr } from "../../lib/i18n";

const ROLES = ["seller", "maker", "ngo", "collector", "processor", "admin"];
const GRANTABLE = ["ngo", "collector", "processor"];

function RoleControl({ user }: { user: any }) {
  const [role, setRole] = useState("");
  const change = useAction((v: { role: string; action: string }) => api.post(`/api/admin/users/${user.id}/roles`, v),
    { success: (r: any) => `${r.action === "grant" ? "Granted" : "Revoked"} ${label(r.role)} for ${r.username}` });
  if (!user.organisation_name) return <span className="text-xs text-charcoal-400">No organisation</span>;
  const roles: string[] = user.roles ?? [];
  return (
    <div className="flex items-center gap-1">
      <select aria-label="Role" className="rounded border border-sand-300 px-1 py-1 text-xs" value={role} onChange={(e) => setRole(e.target.value)}>
        <option value="">Role…</option>
        {GRANTABLE.map((r) => <option key={r} value={r}>{roles.includes(r) ? `Revoke ${label(r)}` : `Grant ${label(r)}`}</option>)}
      </select>
      <Button variant="secondary" className="!px-2 !py-1 text-xs" disabled={!role} loading={change.isPending}
        onClick={() => change.mutate({ role, action: roles.includes(role) ? "revoke" : "grant" })}>Apply</Button>
    </div>
  );
}

export default function AdminUsers() {
  const [params, setParams] = useSearchParams();
  const role = params.get("role") ?? "";
  const [search, setSearch] = useState("");
  const qs = new URLSearchParams();
  if (role) qs.set("role", role);
  if (search) qs.set("q", search);
  const q = useGet<any[]>(`/api/admin/users${qs.toString() ? `?${qs}` : ""}`);
  const setStatus = useAction((v: { id: string; action: "suspend" | "reactivate" }) => api.post(`/api/admin/users/${v.id}/${v.action}`),
    { success: (r: any) => `${r.username} is now ${r.status}` });
  return (
    <div>
      <PageHeader title={role ? `${label(role)}s` : "Users"} subtitle="Suspend or reactivate accounts and manage organisation permissions." />
      <Card actions={<div className="flex gap-2">
        <Input aria-label="Search users" placeholder="Search name or username" value={search} onChange={(e) => setSearch(e.target.value)} className="w-56" />
        <div className="w-40"><Select aria-label="Role filter" options={ROLES} placeholder="All roles" value={role} onChange={(e) => setParams(e.target.value ? { role: e.target.value } : {})} /></div>
      </div>} title="Accounts">
        {q.isLoading ? <LoadingState /> : q.error ? <ErrorState error={q.error} /> : (
          <DataTable rows={q.data ?? []} rowKey={(u) => u.id} columns={[
            { key: "display_name", header: "User", render: (u) => <div><div className="font-medium">{u.display_name} <DemoBadge show={u.is_demo} text="Demo" /></div><div className="font-mono text-xs text-charcoal-500">{u.username}</div></div> },
            { key: "roles", header: "Roles", render: (u) => (u.roles ?? []).map(label).join(", ") },
            { key: "detail", header: "Profile", render: (u) => [u.seller_category && label(u.seller_category), u.maker_type && label(u.maker_type), u.locality].filter(Boolean).join(" · ") || "—" },
            { key: "organisation_name", header: "Organisation", render: (u) => u.organisation_name ? <div>{u.organisation_name} <StatusBadge status={u.organisation_status} /></div> : "—" },
            { key: "phone", header: "Phone", render: (u) => u.phone ?? "—" },
            { key: "status", header: "Status", render: (u) => <StatusBadge status={u.status} /> },
            { key: "created_at", header: "Joined", render: (u) => dateOnly(u.created_at) },
            { key: "perm", header: "Permissions", render: (u) => <RoleControl user={u} /> },
            { key: "actions", header: "", render: (u) => (u.roles ?? []).includes("admin") ? null : u.status === "active"
              ? <Button variant="secondary" className="!px-2 !py-1 text-xs" onClick={() => window.confirm(tr(`Suspend ${u.username}? They will be signed out immediately.`)) && setStatus.mutate({ id: u.id, action: "suspend" })}>Suspend</Button>
              : <Button className="!px-2 !py-1 text-xs" onClick={() => setStatus.mutate({ id: u.id, action: "reactivate" })}>Reactivate</Button> },
          ]} />
        )}
      </Card>
    </div>
  );
}
