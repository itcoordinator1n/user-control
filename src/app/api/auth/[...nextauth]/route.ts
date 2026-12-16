import CredentialsProvider from "next-auth/providers/credentials";
import NextAuth, { DefaultSession } from "next-auth";
import type { JWT } from "next-auth/jwt";
import { jwtDecode} from "jwt-decode";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      accessToken: string;
      /** Expiración del JWT del backend, en segundos (epoch). */
      accessTokenExp?: number;
      permissions: string[];
      platforms: string[];
      platformPermissions: Record<string, string[]>;
      idEmployee?: string | number;
      name?: string | null;
      email?: string | null;
      area?: { name: string; color?: string } | null;
    } & DefaultSession["user"];
    /** `RefreshFailed` cuando no se pudo renovar el token: el cliente cierra sesión. */
    error?: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    accessToken: string;
    accessTokenExp?: number;
    permissions: string[];
    platforms: string[];
    platformPermissions: Record<string, string[]>;
    area: { name: string; color?: string } | null;
    idEmployee: string | number | null;
    error?: string;
  }
}

interface Pay  {
      permissions: string[];
      platforms?: string[];
      platformPermissions?: Record<string, string[]>;
      id?: string | number;
      idEmployee?: string | number;
      name?: string | null;
      email?: string | null;
      area?: { name: string; color?: string };
      /** exp estándar del JWT (segundos). */
      exp?: number;
    }

import { NextAuthOptions } from "next-auth";

// Base del backend (mismo fallback que `src/lib/api.ts`; aquí no se importa ese
// módulo porque arrastra `next-auth/react`, que es solo de cliente).
const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

// Margen antes de la expiración en el que se intenta renovar el token (30 min).
const MARGEN_RENOVACION_SEG = 30 * 60;

// Mapa de permisos → plataforma para inferencia cuando el backend no la envía
const PERMISSION_TO_PLATFORM: Record<string, string> = {
  'RRHH:PERMITS_VIEW':          'permisos',
  'RRHH:PERMITS_REQUEST':       'permisos',
  'EMPLOYEE:PERMITS':           'permisos',
  'RRHH:ADMIN':                 'permisos',
  'RRHH:DASHBOARD':             'permisos',
  'RRHH:APPLICATIONS_MANAGE':   'permisos',
  'BOSS:APPLICATIONS':          'permisos',
  'TICKET:READ':                'tickets',
  'TICKET:CREATE':              'tickets',
  'TICKET:RESPOND':             'tickets',
  'TICKET:ADMIN':               'tickets',
  'TICKET:TECH':                'tickets',
  'TICKET:MGMT':                'tickets',
  'PROD:REGISTER':              'produccion',
  'PROD:VIEW':                  'produccion',
  'PROD:BOARD':                 'produccion',
  'PROD:VALIDATE':              'produccion',
  'PROD:CATALOG':               'produccion',
  'PROD:ADMIN':                 'produccion',
  'PRODUCCION:TIEMPOS':         'produccion',
  'USER:CREATE':                'admin',
  'ROLE:VIEW':                  'admin',
  'ADMIN:VIEW':                 'admin',
  'METRICS:GENERAL':            'permisos',
};

function inferPlatforms(permissions: string[]): string[] {
  const platforms = new Set<string>();
  for (const perm of permissions) {
    const plat = PERMISSION_TO_PLATFORM[perm];
    if (plat) platforms.add(plat);
  }
  return Array.from(platforms);
}

/** Campos del JWT de next-auth que se derivan del accessToken del backend. */
type DerivadoToken = Pick<
  JWT,
  "permissions" | "platforms" | "platformPermissions" | "area" | "idEmployee" | "accessTokenExp"
> & { name?: string; email?: string; id?: string };

/**
 * Decodifica el JWT del backend y deriva permisos, plataformas, área, etc.
 * Se usa al iniciar sesión y cada vez que el token se renueva, para no duplicar lógica.
 */
function derivarDesdeToken(accessToken: string): DerivadoToken {
  const payload: Pay = jwtDecode(accessToken);
  const rawPermissions: string[] = payload?.permissions ?? [];

  // Plataformas: usar las del payload si existen y no están vacías,
  // de lo contrario inferirlas desde los permisos (workaround backend)
  const rawPlatforms: string[] = payload?.platforms ?? [];
  const platforms = rawPlatforms.length > 0 ? rawPlatforms : inferPlatforms(rawPermissions);

  // platformPermissions: normalizar clave "_global" a cada plataforma inferida
  const rawPlatformPerms: Record<string, string[]> = payload?.platformPermissions ?? {};
  const globalPerms: string[] = rawPlatformPerms['_global'] ?? [];
  let platformPermissions: Record<string, string[]>;
  if (globalPerms.length > 0) {
    // El backend usa "_global" → mapear a cada plataforma
    platformPermissions = {};
    for (const plat of platforms) platformPermissions[plat] = globalPerms;
  } else {
    platformPermissions = rawPlatformPerms;
  }

  const derivado: DerivadoToken = {
    permissions: rawPermissions,
    platforms,
    platformPermissions,
    area: payload?.area ?? null,
    idEmployee: payload?.idEmployee ?? null,
    accessTokenExp: typeof payload?.exp === "number" ? payload.exp : undefined,
  };
  if (payload.name) derivado.name = payload.name;
  if (payload.email) derivado.email = payload.email;
  if (payload.id) derivado.id = payload.id.toString();
  return derivado;
}

/** Resultado de `POST /api/auth/refresh`. */
type ResultadoRefresh =
  | { ok: true; token: string }
  | { ok: false; status: number }   // respuesta HTTP no OK (401 = revocado/caducado)
  | { ok: false; status: null };    // fallo de red

async function renovarToken(accessToken: string): Promise<ResultadoRefresh> {
  try {
    const res = await fetch(`${API_URL}/api/auth/refresh`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });
    if (!res.ok) return { ok: false, status: res.status };
    const data = await res.json().catch(() => null);
    if (data && typeof data.token === "string") return { ok: true, token: data.token };
    return { ok: false, status: res.status };
  } catch (error) {
    console.error("[NextAuth] Error de red al renovar token:", error);
    return { ok: false, status: null };
  }
}

/**
 * Login por token: `signIn('credentials', { token })` tras el cambio de contraseña.
 * El backend reemite el JWT (bump de versión) y next-auth v4 no permite inyectarlo
 * desde el cliente, así que se valida aquí contra `get-password-flag` (200 = válido)
 * y se construye el usuario desde el JWT decodificado.
 */
async function autorizarPorToken(token: string) {
  try {
    const res = await fetch(`${API_URL}/api/auth/get-password-flag`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const payload: Pay = jwtDecode(token);
    const id = payload.id ?? payload.idEmployee;
    if (id == null) return null;
    return { id: id.toString(), token };
  } catch (error) {
    console.error("[NextAuth] Token inválido en login por token:", error);
    return null;
  }
}

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        username: { label: "Username", type: "text" },
        password: { label: "Password", type: "password" },
        // JWT ya emitido por el backend (cambio de contraseña); ver `autorizarPorToken`.
        token: { label: "Token", type: "text" },
      },
      async authorize(credentials) {
        if (credentials?.token) {
          return autorizarPorToken(credentials.token);
        }

        const url = `${API_URL}/api/auth/login`;
        const options = {
          method: 'POST',
          body: JSON.stringify({ credentials }),
          headers: { "Content-Type": "application/json" }
        };

        const maxRetries = 2;
        let attempt = 0;

        while (attempt <= maxRetries) {
          try {
            const res = await fetch(url, options);

            if (!res.ok && res.status >= 500 && attempt < maxRetries) {
               attempt++;
               await new Promise(resolve => setTimeout(resolve, 2000));
               continue;
            }

            const data = await res.json();
            console.log("Acceso en el servidor data:", data);

            if (res.ok && data) {
              // El backend puede enviar el usuario anidado en data.user o en la raíz
              const userData = data.user || data;
              return {
                id: userData.id_usuario || userData.id,
                token: data.token,
              };
            }

            return null;

          } catch (error) {
            console.error(`Error connecting to login API (Attempt ${attempt + 1}):`, error);
            if (attempt < maxRetries) {
              attempt++;
              await new Promise(resolve => setTimeout(resolve, 2000));
            } else {
              return null;
            }
          }
        }
        return null;
      }
    })
  ],
  session: {
    strategy: "jwt",
    maxAge: 12 * 60 * 60, // 12 h, alineado con JWT_EXPIRES_IN del backend
    updateAge: 5 * 60,    // la cookie se reescribe (y el callback jwt corre) cada 5 min
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.accessToken = (user as any).token;
        token.id = user.id;
        token.error = undefined;
      }

      if (!token.accessToken) return token;

      // Al iniciar sesión, o si la cookie es anterior a `accessTokenExp`, derivar todo del token
      if (user || !token.accessTokenExp) {
        try {
          Object.assign(token, derivarDesdeToken(token.accessToken));
        } catch (error) {
          console.error("Error decoding JWT in callback:", error);
        }
      }

      // Renovación: si faltan menos de 30 min para que caduque, pedir uno nuevo al backend
      const ahora = Math.floor(Date.now() / 1000);
      if (token.accessTokenExp && ahora > token.accessTokenExp - MARGEN_RENOVACION_SEG) {
        const resultado = await renovarToken(token.accessToken);
        if (resultado.ok) {
          try {
            token.accessToken = resultado.token;
            Object.assign(token, derivarDesdeToken(resultado.token));
            token.error = undefined;
          } catch (error) {
            console.error("Error decoding refreshed JWT:", error);
            token.error = "RefreshFailed";
          }
        } else if (resultado.status !== null) {
          // 401 (TOKEN_REVOKED / caducado) u otro error HTTP: la sesión ya no sirve
          token.error = "RefreshFailed";
        } else if (ahora >= token.accessTokenExp) {
          // Fallo de red: solo se marca si el token ya caducó; si no, se reintenta en el próximo ciclo
          token.error = "RefreshFailed";
        }
      }

      return token;
    },
    async session({ session, token }) {
      if (session?.user) {
        session.user.accessToken = token.accessToken as string;
        session.user.accessTokenExp = token.accessTokenExp;
        session.user.permissions = (token.permissions as string[]) || [];
        session.user.platforms = (token.platforms as string[]) || [];
        session.user.platformPermissions = (token.platformPermissions as Record<string, string[]>) || {};
        session.user.area = (token.area as { name: string; color?: string } | null) ?? null;
        session.user.idEmployee = (token.idEmployee as string | number | undefined) ?? undefined;
        session.user.name = token.name;
        session.user.email = token.email;
        session.user.id = token.id as string;
      }
      session.error = token.error;
      return session;
    },
    async redirect({ url, baseUrl }) {
      // Respetar callbackUrl si es relativa o del mismo origen; si no, al perfil
      if (url.startsWith("/")) return `${baseUrl}${url}`;
      if (url.startsWith(baseUrl)) return url;
      return `${baseUrl}/page/profile`;
    }
  },
  pages: {
    signIn: '/page/login',
    signOut: '/page/landing',
  }
};

const handler = NextAuth(authOptions);

export { handler as GET, handler as POST };
