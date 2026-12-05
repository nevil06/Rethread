import { locale, vocab } from "./i18n";

// Formatting helpers and human labels for controlled vocabularies.

export function grams(g?: number | null): string {
  if (g === null || g === undefined) return "—";
  if (Math.abs(g) >= 1000) return `${(g / 1000).toLocaleString("en-IN", { maximumFractionDigits: 2 })} kg`;
  return `${g.toLocaleString("en-IN")} g`;
}

export function exactGrams(g?: number | null): string {
  if (g === null || g === undefined) return "—";
  return `${g.toLocaleString("en-IN")} g`;
}

/** A lot's fabric, colour or format, showing the seller's own words when they chose "Other". */
export function lotValue(lot: Record<string, any>, field: "fabric_family" | "colour" | "format"): string {
  const typed = lot[`${field === "fabric_family" ? "fabric" : field}_other`];
  return lot[field] === "other" && typed ? typed : label(lot[field]);
}

export const MIN_LISTING_KG = 2;

export function rupees(n?: number | null): string {
  if (n === null || n === undefined) return "—";
  return `₹${n.toLocaleString("en-IN")}`;
}

export function km(m?: number | null): string {
  if (m === null || m === undefined) return "—";
  return `${(m / 1000).toFixed(1)} km`;
}

export function dateTime(v?: string | null): string {
  if (!v) return "—";
  return new Date(v).toLocaleString(locale(), { dateStyle: "medium", timeStyle: "short" });
}

export function dateOnly(v?: string | null): string {
  if (!v) return "—";
  return new Date(v).toLocaleDateString(locale(), { dateStyle: "medium" });
}

const LABELS: Record<string, string> = {
  elastane_blend: "Elastane blend",
  clean_dry: "Clean and dry",
  large_patch: "Large patch",
  medium_patch: "Medium patch",
  small_patch: "Small patch",
  narrow_strip: "Narrow strip",
  mixed_pieces: "Mixed pieces",
  tailoring_shop: "Tailoring shop",
  partially_reserved: "Partially reserved",
  partially_matched: "Partially matched",
  collection_scheduled: "Collection scheduled",
  in_collection: "In collection",
  partially_fulfilled: "Partially fulfilled",
  in_progress: "In progress",
  declared: "Supplier declared",
  collector_inspected: "Collector inspected",
  processor_verified: "Processor verified",
  design_student: "Design student",
  independent_maker: "Independent maker",
  small_business: "Small business",
  social_enterprise: "Social enterprise",
  community_group: "Community group",
  patchwork_bag: "Patchwork bag",
  hair_accessory: "Hair accessory",
  fabric_jewellery: "Fabric jewellery",
  home_decor: "Home décor",
  wet_or_mould: "Wet or mould",
  wrong_fabric: "Wrong fabric",
  too_small: "Too small",
  ngo: "NGO",
};

export function label(v?: string | null): string {
  if (!v) return "—";
  const translated = vocab(v);
  if (translated) return translated;
  if (LABELS[v]) return LABELS[v];
  const s = v.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export const FABRICS = ["cotton", "denim", "polyester", "nylon", "wool", "silk", "linen", "viscose", "elastane_blend", "mixed", "unknown"];
export const FORMATS = ["large_patch", "medium_patch", "small_patch", "strip", "narrow_strip", "trim", "mixed_pieces"];
export const CONDITIONS = ["clean_dry", "dusty", "stained", "damaged", "wet", "contaminated", "unknown"];
export const ACCEPTABLE_CONDITIONS = CONDITIONS.filter((c) => c !== "contaminated");
export const COLOURS = ["white", "black", "grey", "red", "pink", "orange", "yellow", "green", "blue", "navy", "purple", "brown", "beige", "multicolour", "printed"];
export const SELLER_CATEGORIES = ["household", "tailoring_shop", "workshop"];
export const MAKER_TYPES = ["artist", "design_student", "independent_maker", "small_business", "ngo", "other"];
export const ORG_CATEGORIES = ["ngo", "social_enterprise", "community_group", "recycler", "other"];
export const PRODUCT_TYPES = ["patchwork_bag", "purse", "pouch", "hair_accessory", "fabric_jewellery", "home_decor", "clothing", "other"];
export const REJECTION_REASONS = ["stained", "damaged", "wet_or_mould", "contaminated", "wrong_fabric", "too_small", "other"];

export const COLOUR_SWATCH: Record<string, string> = {
  white: "#ffffff", black: "#111827", grey: "#9ca3af", red: "#dc2626", pink: "#ec4899", orange: "#f97316",
  yellow: "#facc15", green: "#16a34a", blue: "#2563eb", navy: "#1e3a8a", purple: "#7c3aed", brown: "#92400e",
  beige: "#e7d7b9", multicolour: "linear-gradient(90deg,#dc2626,#facc15,#16a34a,#2563eb)",
  printed: "repeating-linear-gradient(45deg,#64748b 0 3px,#e2e8f0 3px 6px)",
};

// Approximate public locality centres in west Bengaluru, used to prefill
// coordinates during registration. Users can adjust or use device location.
export const LOCALITIES: { name: string; lat: number; lng: number }[] = [
  { name: "Vijayanagar", lat: 12.9716, lng: 77.533 },
  { name: "Rajajinagar", lat: 12.9915, lng: 77.552 },
  { name: "Basaveshwaranagar", lat: 12.989, lng: 77.537 },
  { name: "Chandra Layout", lat: 12.96, lng: 77.523 },
  { name: "Mahalakshmi Layout", lat: 13.012, lng: 77.546 },
  { name: "Nagarbhavi", lat: 12.96, lng: 77.51 },
  { name: "Rajarajeshwari Nagar", lat: 12.925, lng: 77.518 },
  { name: "Kengeri", lat: 12.908, lng: 77.485 },
  { name: "Malleshwaram", lat: 13.003, lng: 77.57 },
];
