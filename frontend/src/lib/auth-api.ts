import { apiBase } from "./api-base";
export interface Profile {
  id: number;
  username: string | null;
  phone_number: string | null;
  display_name: string;
  avatar_url: string | null;
  last_seen_at: number | null;
  created_at: number;
}

export type Identifier = { username?: string; phone_number?: string };
export type LoginPayload = Identifier & { otp: string };
export type RegisterPayload = LoginPayload & { display_name: string; avatar_url: string | null };
export type FieldName = "username" | "phone_number" | "otp" | "display_name" | "avatar_url";
export type FieldErrors = Partial<Record<FieldName, string>>;

export class AuthError extends Error {
  constructor(
    public status: number,
    message: string,
    public fields: FieldErrors = {},
    public retryAfter: number = 60,
  ) {
    super(message);
    this.name = "AuthError";
  }
}


async function request<T>(path: string, body?: LoginPayload | RegisterPayload, signal?: AbortSignal): Promise<T> {
  let response: Response;
  const controller = new AbortController();
  const forwardAbort = () => controller.abort();
  signal?.addEventListener("abort", forwardAbort, { once: true });
  if (signal?.aborted) controller.abort();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    response = await fetch(`${apiBase()}/auth/${path}`, {
      method: body !== undefined || path === "logout" ? "POST" : "GET",
      credentials: "include",
      cache: "no-store",
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new AuthError(0, "Could not reach the server. Check that the backend is running and the app is opened at localhost or its configured address.");
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", forwardAbort);
  }
  if (response.status === 204) return undefined as T;
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = data && typeof data === "object" && "detail" in data ? data.detail : null;
    const fields: FieldErrors = {};
    if (Array.isArray(detail)) {
      for (const entry of detail) {
        const field = entry?.loc?.at(-1);
        if (["username", "phone_number", "otp", "display_name", "avatar_url"].includes(field)) {
          fields[field as FieldName] = String(entry.msg ?? "Check this field.");
        }
      }
    }
    const fallback = response.status === 429
      ? "Too many attempts. Please wait before trying again."
      : response.status >= 500 ? "The server is unavailable. Please retry."
      : "Check your information and try again.";
    const retry = Number(response.headers.get("Retry-After") ?? 60);
    throw new AuthError(response.status, response.status >= 500 ? fallback :
      typeof detail === "string" ? detail : fallback, fields,
      Number.isFinite(retry) && retry > 0 ? Math.ceil(retry) : 60);
  }
  if (path === "logout" || !data || typeof data !== "object" || !("id" in data) || typeof data.id !== "number" || !("display_name" in data) || typeof data.display_name !== "string") {
    throw new AuthError(0, "The server returned an unexpected response. Please retry.");
  }
  return data as T;
}

export const authApi = {
  me: (signal?: AbortSignal) => request<Profile>("me", undefined, signal),
  login: (payload: LoginPayload) => request<Profile>("login", payload),
  register: (payload: RegisterPayload) => request<Profile>("register", payload),
  logout: () => request<void>("logout"),
};
