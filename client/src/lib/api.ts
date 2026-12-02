import type { Booking, BookingInput, Busy, Site } from "./types";

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
  get slotTaken() { return this.status === 409 && this.message === "slot_taken"; }
}

async function request<T>(method: string, path: string, body?: unknown, raw?: Blob): Promise<T> {
  const headers: Record<string, string> = {};
  if (raw) headers["Content-Type"] = raw.type;
  else if (body !== undefined) headers["Content-Type"] = "application/json";
  let r: Response;
  try {
    r = await fetch("/api" + path, {
      method, headers, credentials: "same-origin",
      body: raw ?? (body === undefined ? undefined : JSON.stringify(body))
    });
  } catch {
    throw new ApiError(0, "Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.");
  }
  const text = await r.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* не JSON */ }
  if (!r.ok) throw new ApiError(r.status, data?.error || `Ошибка сервера (${r.status})`);
  return data as T;
}

export const api = {
  site: () => request<Site>("GET", "/site"),
  saveSite: (site: Site) => request<void>("PUT", "/site", site),
  busy: (from: string, to: string) => request<Busy[]>("GET", `/busy?from=${from}&to=${to}`),
  createBooking: (b: Partial<BookingInput>) => request<{ id: string; total: number }>("POST", "/bookings", b),
  bookings: () => request<Booking[]>("GET", "/bookings"),
  updateBooking: (id: string, patch: Partial<BookingInput>) => request<void>("PATCH", "/bookings/" + encodeURIComponent(id), patch),
  deleteBooking: (id: string) => request<void>("DELETE", "/bookings/" + encodeURIComponent(id)),
  upload: (blob: Blob) => request<{ url: string }>("POST", "/upload", undefined, blob),
  me: () => request<{ email: string }>("GET", "/me"),
  login: (email: string, password: string) => request<{ email: string }>("POST", "/login", { email, password }),
  logout: () => request<void>("POST", "/logout")
};
