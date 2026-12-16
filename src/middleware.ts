import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';

type Rule = {
  pattern: RegExp;
  anyOf?: string[]; // basta con tener uno
  allOf?: string[]; // requiere todos
};

const rules: Rule[] = [
  // Empleado
  { pattern: /^\/page\/profile(?:\/.*)?$/, anyOf: ["USER:READ", "EMPLOYEE:PROFILE"] },
  { pattern: /^\/page\/vacations-permits(?:\/.*)?$/, anyOf: ["RRHH:PERMITS_VIEW", "EMPLOYEE:PERMITS"] },

  // RRHH
  { pattern: /^\/page\/dashboard(?:\/.*)?$/, anyOf: ["METRICS:GENERAL", "RRHH:ADMIN", "RRHH:DASHBOARD", "dashboard:all:view", "dashboard:team:view", "dashboard:team:tree:view", "dashboard:area:view"] },

  // TI / Admin — misma lista que PERMISOS_SISTEMA (app/page/admin/_lib/secciones.ts)
  // y que routePermission del sidebar. Sin exigencia de plataforma `admin` (ver isAuthorized).
  { pattern: /^\/page\/admin(?:\/.*)?$/, anyOf: ["ADMIN:USERS", "dashboard:all:view", "ROLE:VIEW", "AUDIT:ALL", "AUDIT:AREA"] },

  // Jefe / Aplicaciones
  { pattern: /^\/page\/applications(?:\/.*)?$/, anyOf: ["RRHH:APPLICATIONS_MANAGE", "BOSS:APPLICATIONS"] },

  // Tickets — portal del usuario (misma lista que routePermission del sidebar)
  { pattern: /^\/page\/tickets(?:\/.*)?$/, anyOf: ["TICKET:READ", "TICKET:CREATE", "TICKET:TECH", "TICKET:MGMT", "TICKET:ADMIN"] },

  // Tickets — técnico
  { pattern: /^\/page\/tech(?:\/.*)?$/, anyOf: ["TICKET:RESPOND", "TICKET:ADMIN", "TICKET:TECH"] },

  // Tickets — administración IT
  { pattern: /^\/page\/ticket-admin(?:\/.*)?$/, anyOf: ["TICKET:ADMIN"] },

  // Tickets — gerencia
  { pattern: /^\/page\/ticket-mgmt(?:\/.*)?$/, anyOf: ["TICKET:READ", "TICKET:ADMIN", "TICKET:MGMT"] },

  // Produccion
  { pattern: /^\/page\/produccion(?:\/.*)?$/, anyOf: ["PROD:REGISTER", "PROD:VIEW", "PROD:BOARD", "PROD:VALIDATE", "PROD:CATALOG", "PROD:ADMIN", "PRODUCCION:TIEMPOS"] },

  // Conciliacion / Control de equipos
  // Estaba en protectedRoutes pero SIN regla, asi que bastaba con estar
  // autenticado: los 140 usuarios con rol Empleado podian entrar al modulo.
  { pattern: /^\/page\/conciliacion(?:\/.*)?$/, anyOf: ["CONCILIACION:READ", "EQUIPO:READ", "EQUIPO:ADMIN"] },

  // Mercadeo
  // El modulo entero estaba fuera del middleware: no figuraba ni en `rules` ni en
  // `protectedRoutes`, asi que cualquier usuario autenticado entraba escribiendo la
  // URL. Lo unico que hacia el permiso era ocultar el enlace del menu.
  // Los slugs son los mismos que declara `app-sidebar.tsx` (routePermission), para que
  // el menu y la puerta digan lo mismo.
  { pattern: /^\/page\/marketingDashboard(?:\/.*)?$/, anyOf: ["MARKETING:DASHBOARD", "COMPARISON:VIEW"] },
  { pattern: /^\/page\/comparisonByDates(?:\/.*)?$/, anyOf: ["COMPARISON:VIEW", "COMPARISON:MANAGE"] },
  { pattern: /^\/page\/comparisonTable(?:\/.*)?$/,   anyOf: ["COMPARISON:VIEW", "COMPARISON:MANAGE"] },
  { pattern: /^\/page\/comparison(?:\/.*)?$/,        anyOf: ["COMPARISON:VIEW", "COMPARISON:MANAGE"] },
  { pattern: /^\/page\/comparisonDashboard(?:\/.*)?$/, anyOf: ["COMPARISON:VIEW", "COMPARISON:MANAGE"] },
  { pattern: /^\/page\/price-comparison(?:\/.*)?$/,  anyOf: ["COMPARISON:VIEW", "COMPARISON:MANAGE"] },
  // `products` es el CRUD de las listas de comparacion. El sidebar lo declara con
  // PRODUCT:READ / PRODUCT:CREATE, pero esos permisos NO EXISTEN en la tabla `permiso`:
  // usarlos aqui dejaria la pagina inaccesible para todos. Se exige COMPARISON:MANAGE,
  // que es justamente "gestionar listas de productos para comparacion de precios" y lo
  // tienen las 4 personas de Mercadeo.
  { pattern: /^\/page\/products(?:\/.*)?$/,          anyOf: ["COMPARISON:MANAGE"] },
];

export async function middleware(req: NextRequest) {
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
  const pathname = req.nextUrl.pathname;

  const publicRoutes = ['/page/landing', '/page/login'];
  const protectedRoutes = [
    '/page/admin',
    '/page/profile',
    '/page/applications',
    '/page/vacations-permits',
    '/page/dashboard',
    '/page/tickets',
    '/page/tech',
    '/page/ticket-admin',
    '/page/ticket-mgmt',
    '/page/produccion',
    '/page/conciliacion',
    '/page/marketingDashboard',
    '/page/comparisonByDates',
    '/page/comparisonTable',
    '/page/comparison',
    '/page/comparisonDashboard',
    '/page/price-comparison',
    '/page/products',
  ];

  const isPublic = (path: string) => publicRoutes.includes(path);
  const matchRule = (path: string) => rules.find(r => r.pattern.test(path));
  
  // Helper para validar permisos en una plataforma o de forma global
  const hasPermission = (token: any, perm: string, platform?: string) => {
    if (!token) return false;
    
    // Si se especifica plataforma, buscar ahí primero
    if (platform && token.platformPermissions?.[platform]?.includes(perm)) {
      return true;
    }
    
    // Fallback a permisos globales (compatibilidad)
    return token.permissions?.includes(perm) || false;
  };

  const isAuthorized = (token: any, rule: Rule) => {
    // Determinar la plataforma basándonos en el pathname (ejemplo simple)
    let platform = '';
    if (pathname.startsWith('/page/tickets') || pathname.startsWith('/page/tech') || 
        pathname.startsWith('/page/ticket-admin') || pathname.startsWith('/page/ticket-mgmt')) {
      platform = 'tickets';
    } else if (pathname.startsWith('/page/produccion')) {
      platform = 'produccion';
    // /page/admin ya no exige la plataforma `admin`: basta el permiso (alineado con backend)
    } else if (pathname.startsWith('/page/vacations-permits') || pathname.startsWith('/page/dashboard')) {
      platform = 'permisos';
    }

    // Si hay una plataforma detectada, el usuario DEBE tenerla asignada
    if (platform && token.platforms && !token.platforms.includes(platform)) {
      return { authorized: false, reason: 'platform_missing' };
    }

    const perms = token.permissions || [];
    
    if (rule.anyOf) {
      const ok = rule.anyOf.some(p => hasPermission(token, p, platform));
      if (!ok) return { authorized: false, reason: 'permission_missing' };
    }
    
    if (rule.allOf) {
      const ok = rule.allOf.every(p => hasPermission(token, p, platform));
      if (!ok) return { authorized: false, reason: 'permission_missing' };
    }

    return { authorized: true };
  };

  // Ruta pública con usuario autenticado → redirigir
  if (token && isPublic(pathname)) {
    return NextResponse.redirect(new URL('/page/profile', req.url));
  }

  // Ruta protegida sin usuario autenticado → redirigir a login
  if (!token && protectedRoutes.some(route => pathname.startsWith(route))) {
    return NextResponse.redirect(new URL('/page/login', req.url));
  }

  // Validar permisos para rutas con reglas específicas
  const rule = matchRule(pathname);
  if (rule && token) {
    const { authorized, reason } = isAuthorized(token, rule);

    if (!authorized) {
      // Si falta la plataforma, redirigir a una página específica o forbiden
      const target = reason === 'platform_missing' ? '/page/forbiden' : '/page/forbiden';
      return NextResponse.redirect(new URL(target, req.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  // `/login` no existe como ruta (el login vive en /page/login). `/restablecer`
  // se deja fuera a propósito: es pública por enlace de un solo uso y meterla en
  // el matcher la redirigiría al perfil si hubiera una sesión abierta.
  matcher: ['/', '/page/:path*'],
};
