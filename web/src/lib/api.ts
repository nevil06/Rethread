// Small fetch wrapper. All requests go to /api on the same origin (Vite proxies
// to the FastAPI container). The JWT is attached from localStorage.
//
// Prototype note: storing the token in localStorage is simple but readable by
// any script on the page (XSS risk). A production build should use an
// HttpOnly, SameSite cookie instead. See DECISIONS.md.

const TOKEN_KEY = "rethread.token";

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

// Each order's private key, returned once when it is placed. Kept only in this browser; it
// unlocks the delivery address on the order page, so another person with the code sees no address.
const ORDER_KEYS = "rethread.orders";

export const orderKeys = {
  all: (): Record<string, string> => {
    try {
      return JSON.parse(localStorage.getItem(ORDER_KEYS) ?? "{}");
    } catch {
      return {};
    }
  },
  get: (code: string) => orderKeys.all()[code.toUpperCase()],
  set: (code: string, key: string) =>
    localStorage.setItem(ORDER_KEYS, JSON.stringify({ ...orderKeys.all(), [code.toUpperCase()]: key })),
};

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function messageFrom(body: unknown, fallback: string): string {
  if (body && typeof body === "object" && "detail" in body) {
    const detail = (body as { detail: unknown }).detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) {
      // Pydantic validation errors
      return detail
        .map((d: { loc?: unknown[]; msg?: string }) => {
          const field = (d.loc ?? []).filter((x) => x !== "body").join(".");
          return field ? `${field}: ${d.msg}` : d.msg;
        })
        .join("; ");
    }
  }
  return fallback;
}

async function request<T>(method: string, url: string, body?: unknown, isForm = false): Promise<T> {
  const headers: Record<string, string> = {};
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  const order = url.match(/^\/api\/shop\/orders\/([^/?]+)/);
  const orderKey = order && orderKeys.get(order[1]);
  if (orderKey) headers["X-Order-Key"] = orderKey;
  if (body !== undefined && !isForm) headers["Content-Type"] = "application/json";
  const res = await fetch(url, {
    method,
    headers,
    body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
  });
  const text = await res.text();
  // A proxy error page (e.g. HTML 502 while the API restarts) is not JSON; keep the status-based message.
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    if (res.ok) throw new ApiError(res.status, "The server sent an unreadable response");
  }
  if (!res.ok) {
    if (res.status === 401 && token) {
      tokenStore.clear();
      window.dispatchEvent(new Event("rethread:logout"));
    }
    throw new ApiError(res.status, messageFrom(data, `Request failed (${res.status})`));
  }
  return data as T;
}

export const api = {
  get: <T = any>(url: string) => request<T>("GET", url),
  post: <T = any>(url: string, body?: unknown) => request<T>("POST", url, body ?? {}),
  patch: <T = any>(url: string, body?: unknown) => request<T>("PATCH", url, body ?? {}),
  del: <T = any>(url: string) => request<T>("DELETE", url),
  upload: <T = any>(url: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<T>("POST", url, form, true);
  },
};

// Seeded marketplace products use bundled illustrations (web/public/demo); uploads come from the API.
export const uploadUrl = (name?: string | null) =>
  !name ? undefined : name.startsWith("demo/") ? `/${name}` : `/api/uploads/${name}`;
