import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth, type Role } from "../lib/auth";
import { useCart } from "../lib/cart";
import { LanguageSwitch, t } from "../lib/i18n";
import { label } from "../lib/format";
import { cx, DemoBadge } from "./ui";
import { ErrorBoundary } from "./ErrorBoundary";
import * as I from "./Icons";

interface NavItem { to: string; label: string; end?: boolean; icon: ReactNode }

const NAV: Record<Role, { title: string; items: NavItem[] }> = {
  seller: { title: "Supplier", items: [
    { to: "/seller", label: "Overview", end: true, icon: <I.IconHome /> },
    { to: "/seller/new", label: "Add material", icon: <I.IconPlus /> },
    { to: "/seller/inventory", label: "Inventory", icon: <I.IconBox /> },
    { to: "/seller/collections", label: "Collections", icon: <I.IconTruck /> },
  ] },
  maker: { title: "Buyer / Maker", items: [
    { to: "/maker", label: "Overview", end: true, icon: <I.IconHome /> },
    { to: "/maker/new", label: "Request material", icon: <I.IconPlus /> },
    { to: "/maker/requests", label: "My requests", icon: <I.IconList /> },
    { to: "/maker/matching", label: "Matching", icon: <I.IconSpark /> },
    { to: "/maker/tracking", label: "Collection tracking", icon: <I.IconTruck /> },
    { to: "/maker/hub-stock", label: "Hub stock", icon: <I.IconBox /> },
    { to: "/maker/products", label: "Shop listings", icon: <I.IconTag /> },
    { to: "/maker/sales", label: "Sales", icon: <I.IconInbox /> },
  ] },
  ngo: { title: "Collection partner", items: [
    { to: "/ngo", label: "Overview", end: true, icon: <I.IconHome /> },
    { to: "/ngo/organisation", label: "Organisation", icon: <I.IconBuilding /> },
    { to: "/ngo/batches", label: "Collections", icon: <I.IconTruck /> },
    { to: "/ngo/map", label: "Route map", icon: <I.IconMap /> },
    { to: "/ngo/receiving", label: "Hub receiving", icon: <I.IconInbox /> },
  ] },
  collector: { title: "Collector", items: [
    { to: "/collector", label: "My pickups", end: true, icon: <I.IconTruck /> },
    { to: "/ngo/map", label: "Route map", icon: <I.IconMap /> },
  ] },
  processor: { title: "Processing", items: [
    { to: "/processor", label: "Inspection queue", end: true, icon: <I.IconFlask /> },
    { to: "/processor/records", label: "Processing records", icon: <I.IconFile /> },
  ] },
  admin: { title: "Admin", items: [
    { to: "/admin", label: "Overview", end: true, icon: <I.IconChart /> },
    { to: "/admin/map", label: "Network map", icon: <I.IconMap /> },
    { to: "/admin/collectors", label: "Collectors & pickups", icon: <I.IconTruck /> },
    { to: "/admin/users", label: "Users", icon: <I.IconUsers /> },
    { to: "/admin/ngos", label: "NGOs", icon: <I.IconBuilding /> },
    { to: "/admin/inventory", label: "Inventory", icon: <I.IconBox /> },
    { to: "/admin/requests", label: "Requests", icon: <I.IconList /> },
    { to: "/admin/allocations", label: "Allocations", icon: <I.IconLayers /> },
    { to: "/admin/batches", label: "Collections", icon: <I.IconTruck /> },
    { to: "/admin/processing", label: "Processing", icon: <I.IconFlask /> },
    { to: "/admin/products", label: "Products", icon: <I.IconTag /> },
    { to: "/admin/orders", label: "Orders", icon: <I.IconInbox /> },
    { to: "/admin/audit", label: "Audit log", icon: <I.IconShield /> },
    { to: "/admin/demo", label: "Demo controls", icon: <I.IconRefresh /> },
  ] },
};

const ROLE_ORDER: Role[] = ["admin", "ngo", "processor", "collector", "maker", "seller"];

export function Logo({ light, compact }: { light?: boolean; compact?: boolean }) {
  return (
    <Link to="/" className="group flex items-center gap-2.5" aria-label="Rethread home">
      <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-forest-500 to-forest-700 shadow-sm transition group-hover:rotate-[-6deg]">
        <svg viewBox="0 0 32 32" className="h-6 w-6" aria-hidden>
          <path d="M7 22c4-11 11-11 17-13" stroke="white" strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <path d="M7 15c4-4 9-4 14-7" stroke="#cfdcc6" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <circle cx="24" cy="9" r="2" fill="white" />
        </svg>
      </span>
      {!compact && (
        <span className={cx("font-display text-xl font-semibold tracking-tight", light ? "text-white" : "text-charcoal-900")}>
          Re<span className={light ? "text-sage-200" : "text-forest-600"}>thread</span>
        </span>
      )}
    </Link>
  );
}

function NavItemLink({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  return (
    <NavLink to={item.to} end={item.end} onClick={onNavigate}
      className={({ isActive }) => cx("group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition",
        isActive ? "bg-white/[0.12] font-medium text-white" : "text-forest-100/80 hover:bg-white/[0.06] hover:text-white")}>
      {({ isActive }) => (<>
        {isActive && <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-sage-300" />}
        <span className={cx("transition", isActive ? "text-sage-200" : "text-forest-200/70 group-hover:text-sage-200")}>{item.icon}</span>
        {t(item.label)}
      </>)}
    </NavLink>
  );
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useAuth();
  if (!user) return null;
  const roles = ROLE_ORDER.filter((r) => user.roles.includes(r));
  return (
    <nav className="flex flex-col gap-6 px-3 py-5" aria-label="Main">
      {roles.map((role) => (
        <div key={role}>
          <div className="px-3 pb-2 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-sage-300/70">{t(NAV[role].title)}</div>
          <ul className="space-y-0.5">{NAV[role].items.map((item) => <li key={item.to}><NavItemLink item={item} onNavigate={onNavigate} /></li>)}</ul>
        </div>
      ))}
      <div>
        <div className="px-3 pb-2 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-sage-300/70">{t("Account")}</div>
        <ul className="space-y-0.5">
          {[{ to: "/history", label: "History", icon: <I.IconClock /> }, { to: "/profile", label: "Profile", icon: <I.IconUser /> },
            { to: "/shop", label: "Marketplace", icon: <I.IconLeaf /> }].map((i) => <li key={i.to}><NavItemLink item={i} onNavigate={onNavigate} /></li>)}
        </ul>
      </div>
    </nav>
  );
}

function SidebarShell({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useAuth();
  return (
    <div className="flex h-full flex-col bg-gradient-to-b from-forest-800 via-forest-800 to-forest-900">
      <div className="px-5 py-5"><Logo light /></div>
      <div className="flex-1 overflow-y-auto"><Sidebar onNavigate={onNavigate} /></div>
      {user && (
        <div className="m-3 rounded-xl bg-white/[0.07] p-3 text-xs text-forest-100">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-sage-300 font-semibold text-forest-900">{user.display_name.charAt(0)}</span>
            <div className="min-w-0">
              <div className="truncate font-medium text-white">{user.display_name}</div>
              <div className="truncate text-forest-200/80">{user.roles.map(label).join(" · ")}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function AppLayout({ children }: { children?: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [location.pathname]);
  return (
    <div className="min-h-screen lg:flex">
      <aside className="hidden w-[17rem] shrink-0 lg:block">
        <div className="sticky top-0 h-screen"><SidebarShell /></div>
      </aside>
      {open && (
        <div className="fixed inset-0 z-[1200] animate-fade-in bg-charcoal-900/50 lg:hidden" onClick={() => setOpen(false)}>
          <aside className="h-full w-72 animate-slide-in" onClick={(e) => e.stopPropagation()}><SidebarShell onNavigate={() => setOpen(false)} /></aside>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-[1000] flex items-center justify-between gap-3 border-b border-sand-200/80 bg-canvas/85 px-4 py-3 backdrop-blur-md lg:px-8">
          <div className="flex items-center gap-3">
            <button className="rounded-lg p-2 text-charcoal-800 hover:bg-sand-100 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><I.IconMenu /></button>
            <div className="lg:hidden"><Logo compact /></div>
            {user?.organisation_name && <span className="hidden items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs text-charcoal-500 ring-1 ring-sand-200 md:inline-flex"><I.IconBuilding size={14} />{user.organisation_name}</span>}
          </div>
          {user && (
            <div className="flex items-center gap-3 text-sm">
              <LanguageSwitch />
              <DemoBadge show={user.is_demo} text={t("Demo account")} />
              <span translate="no" className="hidden font-medium text-charcoal-700 sm:inline">{user.display_name}</span>
              <button onClick={() => { logout(); navigate("/login"); }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-sand-300 bg-white px-3 py-1.5 text-sm text-charcoal-700 transition hover:border-forest-300 hover:text-forest-700">
                <I.IconLogout size={16} /><span className="hidden sm:inline">{t("Log out")}</span>
              </button>
            </div>
          )}
        </header>
        <main key={location.pathname} className="mx-auto max-w-7xl animate-fade-in px-4 py-7 lg:px-8"><ErrorBoundary>{children ?? <Outlet />}</ErrorBoundary></main>
      </div>
    </div>
  );
}

function CartLink() {
  const { count } = useCart();
  return (
    <Link to="/cart" className="relative rounded-lg px-2.5 py-2 text-charcoal-600 hover:text-forest-700" aria-label={`Cart, ${count} items`}>
      <I.IconBox size={20} />
      {count > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-clay-500 px-1 text-[11px] font-semibold text-white">{count}</span>}
    </Link>
  );
}

export function PublicLayout({ children }: { children?: ReactNode }) {
  const { user } = useAuth();
  const location = useLocation();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <div className="flex min-h-screen flex-col">
      <header className={cx("sticky top-0 z-[1000] transition", scrolled ? "border-b border-sand-200 bg-canvas/90 backdrop-blur-md" : "bg-transparent")}>
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5">
          <Logo />
          <nav className="flex items-center gap-1 text-sm sm:gap-2">
            <LanguageSwitch className="hidden sm:inline-flex" />
            <Link to="/about#how" className="hidden rounded-lg px-3 py-2 text-charcoal-600 hover:text-forest-700 md:block">How it works</Link>
            <Link to="/impact" className="rounded-lg px-3 py-2 text-charcoal-600 hover:text-forest-700">Impact</Link>
            <Link to="/shop" className="rounded-lg px-3 py-2 font-medium text-charcoal-700 hover:text-forest-700">Shop</Link>
            <CartLink />
            {user ? <Link to="/" className="rounded-xl bg-forest-600 px-4 py-2 font-medium text-white shadow-sm hover:bg-forest-700">Dashboard</Link>
              : <><Link to="/login" className="rounded-lg px-3 py-2 text-charcoal-600 hover:text-forest-700">Log in</Link>
                <Link to="/register" className="rounded-xl bg-forest-600 px-4 py-2 font-medium text-white shadow-sm hover:bg-forest-700">Join</Link></>}
          </nav>
        </div>
      </header>
      <main className="flex-1"><ErrorBoundary key={location.pathname}>{children ?? <Outlet />}</ErrorBoundary></main>
      <Footer />
    </div>
  );
}

function Footer() {
  return (
    <footer className="mt-20 bg-forest-900 text-forest-100">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div>
          <Logo light />
          <p className="mt-4 max-w-sm text-sm text-forest-200/80">Demand-driven circular textile recovery. Scattered offcuts from homes and tailoring shops, combined into material makers can actually use, with a traceable journey.</p>
        </div>
        {[
          ["Platform", [["How it works", "/about#how"], ["Live impact", "/impact"], ["Marketplace", "/shop"], ["Your data & privacy", "/privacy"]]],
          ["Participate", [["Supply offcuts", "/register"], ["Request material", "/register"], ["Become a collection partner", "/register"]]],
          ["Project", [["Log in", "/login"], ["Demo accounts", "/login"], ["Source on GitHub", "https://github.com/nevil06/Rethread"]]],
        ].map(([title, links]) => (
          <div key={title as string}>
            <div className="text-xs font-semibold uppercase tracking-[0.16em] text-sage-300">{title as string}</div>
            <ul className="mt-4 space-y-2 text-sm">
              {(links as string[][]).map(([l, to]) => (
                <li key={l}>{to.startsWith("http") ? <a href={to} target="_blank" rel="noreferrer" className="text-forest-100/80 hover:text-white">{l}</a>
                  : <Link to={to} className="text-forest-100/80 hover:text-white">{l}</Link>}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-2 px-4 py-5 text-xs text-forest-200/70">
          <span>Rethread · HackBites 4.0 prototype · Global Academy of Technology, Bengaluru</span>
          <span>All people, organisations and locations shown are fictional demonstration data · Map data © OpenStreetMap contributors</span>
        </div>
      </div>
    </footer>
  );
}
