/** Base del backend; con fallback para que en local no salga `undefined/api/...`. */
export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";
