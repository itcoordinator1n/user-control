/**
 * Helpers compartidos para hablar con el backend con la sesión del usuario.
 *
 * - `API_URL`: base del backend con fallback local (misma idea que
 *   `app/page/dashboard/_lib/api-url.ts`, centralizada aquí para toda la app).
 * - `fetchConSesion`: añade `Authorization: Bearer` y, si el backend responde
 *   `401 { code: "TOKEN_REVOKED" }` (usuario desactivado, roles cambiados,
 *   contraseña reseteada...), cierra la sesión de next-auth antes de lanzar.
 * - `leerError`: extrae el `error` del cuerpo JSON o devuelve un genérico.
 */
import { signOut } from "next-auth/react";

export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

export const CODIGO_TOKEN_REVOCADO = "TOKEN_REVOKED";

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

/** Lee `{ error }` del cuerpo (si es JSON); si no, un mensaje genérico por status. */
export async function leerError(res: Response): Promise<string> {
  try {
    const body = await res.clone().json();
    if (body && typeof body.error === "string" && body.error) return body.error;
    if (body && typeof body.message === "string" && body.message) return body.message;
  } catch {
    /* cuerpo vacío o no JSON */
  }
  if (res.status === 401) return "Sesión no válida";
  if (res.status === 403) return "No tienes permiso para esta acción";
  if (res.status === 404) return "Recurso no encontrado";
  return `Error ${res.status}`;
}

let cerrandoSesion = false;

/** Cierra sesión una sola vez (solo en cliente) y redirige al login. */
export function cerrarSesionPorRevocacion() {
  if (typeof window === "undefined" || cerrandoSesion) return;
  cerrandoSesion = true;
  void signOut({ callbackUrl: "/page/login" });
}

/**
 * `fetch` con token de sesión. `path` puede ser relativo (`/api/...`) o absoluto.
 * Si `init.body` es un string u objeto plano (no FormData/Blob) se añade
 * `Content-Type: application/json`. Devuelve la `Response` tal cual (no lanza
 * por `!res.ok`) salvo en 401 TOKEN_REVOKED, donde cierra sesión y lanza.
 */
export async function fetchConSesion(
  path: string,
  init: RequestInit = {},
  token?: string | null,
): Promise<Response> {
  const url = /^https?:\/\//.test(path) ? path : `${API_URL}${path}`;
  const headers = new Headers(init.headers ?? {});
  if (token && !headers.has("Authorization")) headers.set("Authorization", `Bearer ${token}`);

  const body = init.body;
  const esBinario =
    typeof FormData !== "undefined" && body instanceof FormData ||
    typeof Blob !== "undefined" && body instanceof Blob ||
    typeof URLSearchParams !== "undefined" && body instanceof URLSearchParams;
  if (body != null && !esBinario && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(url, { ...init, headers });

  if (res.status === 401) {
    let code: string | undefined;
    let msg = "Sesión caducada";
    try {
      const data = await res.clone().json();
      code = data?.code;
      if (typeof data?.error === "string") msg = data.error;
    } catch {
      /* sin cuerpo JSON */
    }
    if (code === CODIGO_TOKEN_REVOCADO) {
      cerrarSesionPorRevocacion();
      throw new ApiError(msg, 401, code);
    }
  }

  return res;
}
