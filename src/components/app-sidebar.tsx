"use client";

import type React from "react";
import { useMemo, useState } from "react";
import { signOut, useSession } from "next-auth/react";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  ChevronDown,
  LogOut,
  Settings,
  User,
  Users,
  HandCoins,
  Ticket,
  Factory,
  ClipboardList,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@/components/ui/sidebar";
import Link from "next/link";

// ---------------- Types ----------------
type SubItem = { title: string; url: string; id: string };
type NavItem = {
  title: string;
  icon: React.ElementType;
  url?: string;
  id: string;
  subItems?: SubItem[];
};

// ---------------- Data base (sin filtro) ----------------
const sidebarNavigation: NavItem[] = [
  {
    title: "Perfil",
    icon: User,
    id: "perfil",
    subItems: [
      {
        title: "Historial de marcaje",
        url: "/page/profile",
        id: "perfil-historial",
      },
    ],
  },
  {
    title: "Recursos Humanos",
    icon: Users,
    id: "recursos-humanos",
    subItems: [
      {
        title: "Solicitudes",
        url: "/page/applications",
        id: "rh-aplicaciones",
      },
      { title: "Permisos", url: "/page/vacations-permits", id: "rh-permits" },
    ],
  },
  {
    title: "Sistemas / TI",
    icon: Settings,
    id: "sistemas-ti",
    subItems: [
      { title: "Usuarios", url: "/page/admin/usuarios", id: "ti-usuarios" },
      { title: "Roles", url: "/page/admin/roles", id: "ti-roles" },
      { title: "Auditoría", url: "/page/admin/auditoria", id: "ti-auditoria" },
    ],
  },
  {
    title: "Mercadeo",
    icon: HandCoins,
    id: "mercadeo",
    subItems: [
      {
        title: "Dashboard",
        url: "/page/marketingDashboard",
        id: "mercadeo-dashboard",
      },
      {
        title: "Comparacion Por fechas",
        url: "/page/comparisonByDates",
        id: "mercadeo-fechas",
      },
      {
        title: "Comparacion Por cadena",
        url: "/page/comparisonTable",
        id: "mercadeo-cadenas",
      },
      {
        title: "Comparaciones",
        url: "/page/comparison",
        id: "mercadeo-comparaciones",
      },
      {
        title: "Productos",
        url: "/page/products",
        id: "mercadeo-productos",
      },
    ],
  },
  {
    title: "Soporte IT",
    icon: Ticket,
    id: "soporte-it",
    subItems: [
      { title: "Mis tickets",       url: "/page/tickets",       id: "tickets-portal" },
      { title: "Tablero técnico",   url: "/page/tech",          id: "tickets-tech" },
      { title: "Administración IT", url: "/page/ticket-admin",  id: "tickets-admin" },
      { title: "Gerencia",          url: "/page/ticket-mgmt",   id: "tickets-mgmt" },
    ],
  },
  {
    title: "Producción",
    icon: Factory,
    id: "produccion",
    subItems: [
      { title: "Control de tiempos", url: "/page/produccion/control-tiempos", id: "produccion-tiempos" },
    ],
  },
  {
    title: "Conciliación",
    icon: ClipboardList,
    id: "conciliacion",
    subItems: [
      { title: "Resumen",             url: "/page/conciliacion",                id: "conc-resumen" },
      { title: "Campaña de búsqueda", url: "/page/conciliacion/campana",        id: "conc-campana" },
      { title: "Emparejamiento",      url: "/page/conciliacion/emparejamiento", id: "conc-empar" },
      { title: "Candidatos a baja",   url: "/page/conciliacion/candidatos-baja",id: "conc-baja" },
      { title: "Nuevos por registrar",url: "/page/conciliacion/por-registrar",  id: "conc-registrar" },
      { title: "Importar archivo",    url: "/page/conciliacion/importar",       id: "conc-import" },
    ],
  },
  {
    title: "Metricas",
    icon: BarChart3,
    id: "metricas",
    subItems: [
      { title: "Dashboard", url: "/page/dashboard", id: "metricas-dashboard" },
    ],
  },
  {
    // Sin url: se renderiza como botón que llama a signOut (ver render abajo)
    title: "Cerrar Sesión",
    icon: LogOut,
    id: "logout",
  },
];

// ---------------- Mapa de permisos por ruta ----------------
// Cada ruta acepta CUALQUIERA de los slugs listados (nuevo + legacy)
const routePermission: Record<string, string[]> = {
  "/page/profile":         ["USER:READ", "EMPLOYEE:PROFILE"],
  "/page/vacations-permits": ["RRHH:PERMITS_VIEW", "EMPLOYEE:PERMITS"],
  "/page/dashboard":       ["METRICS:GENERAL", "RRHH:ADMIN", "RRHH:DASHBOARD", "dashboard:all:view", "dashboard:team:view", "dashboard:team:tree:view", "dashboard:area:view"],
  // Sistema: la entrada general y cada sección (contrato §5). Misma lista que middleware.ts.
  "/page/admin":           ["ADMIN:USERS", "dashboard:all:view", "ROLE:VIEW", "AUDIT:ALL", "AUDIT:AREA"],
  "/page/admin/usuarios":  ["ADMIN:USERS", "dashboard:all:view"],
  "/page/admin/roles":     ["ROLE:VIEW", "ADMIN:USERS"],
  "/page/admin/auditoria": ["AUDIT:ALL", "AUDIT:AREA"],
  "/page/applications":    ["RRHH:APPLICATIONS_MANAGE", "BOSS:APPLICATIONS"],
  "/page/tech":            ["TICKET:RESPOND", "TICKET:ADMIN", "TICKET:TECH"],
  "/page/ticket-admin":    ["TICKET:ADMIN"],
  "/page/ticket-mgmt":     ["TICKET:READ", "TICKET:ADMIN", "TICKET:MGMT"],
  "/page/tickets":         ["TICKET:READ", "TICKET:CREATE", "TICKET:TECH", "TICKET:MGMT", "TICKET:ADMIN"],

  // Producción
  "/page/conciliacion":    ["CONCILIACION:READ", "EQUIPO:READ", "EQUIPO:ADMIN"],
  "/page/produccion/control-tiempos": ["PROD:REGISTER", "PROD:VIEW", "PROD:BOARD", "PROD:VALIDATE", "PROD:CATALOG", "PROD:ADMIN", "PRODUCCION:TIEMPOS"],

  // Marketing
  "/page/marketingDashboard": ["MARKETING:DASHBOARD", "COMPARISON:VIEW"],
  "/page/comparisonByDates":  ["COMPARISON:VIEW", "COMPARISON:MANAGE"],
  "/page/comparisonTable":    ["COMPARISON:VIEW", "COMPARISON:MANAGE"],
  "/page/comparison":         ["COMPARISON:VIEW", "COMPARISON:MANAGE"],
  // Igual que el middleware: PRODUCT:* no existe en la tabla de permisos
  "/page/products":           ["COMPARISON:MANAGE"],
};

export function AppSidebar() {
  const { data: session, status } = useSession();
  const { setOpenMobile } = useSidebar();
  const pathname = usePathname() ?? "";

  const canAccessRoute = (url: string) => {
    const user = session?.user as any;
    if (!user) return false;

    // Determinar la plataforma requerida por la ruta (sincronizado con middleware.ts)
    let platform = '';
    if (url.startsWith('/page/tickets') || url.startsWith('/page/tech') || 
        url.startsWith('/page/ticket-admin') || url.startsWith('/page/ticket-mgmt')) {
      platform = 'tickets';
    } else if (url.startsWith('/page/produccion')) {
      platform = 'produccion';
    // /page/admin ya no exige la plataforma `admin`: basta el permiso (igual que middleware)
    } else if (url.startsWith('/page/vacations-permits') || url.startsWith('/page/dashboard')) {
      platform = 'permisos';
    }

    const userPlatforms = user.platforms || [];

    // Si la ruta exige una plataforma, el usuario DEBE tenerla asignada
    if (platform && !userPlatforms.includes(platform)) return false;

    // Coincidencia por PREFIJO mas especifico, no por URL exacta: los subitems
    // como /page/conciliacion/campana no tenian entrada propia en
    // routePermission y caian en el `return true` de abajo, dejando el modulo
    // visible para cualquiera. Se ordena por longitud para que la clave mas
    // especifica gane sobre la general.
    const claveRuta = Object.keys(routePermission)
      .filter((k) => url === k || url.startsWith(k + "/"))
      .sort((a, b) => b.length - a.length)[0];
    const requiredPerms = claveRuta ? routePermission[claveRuta] : undefined;
    if (!requiredPerms || requiredPerms.length === 0) return true;

    // Al menos uno de los permisos requeridos (en la plataforma o global)
    return requiredPerms.some(perm => {
      if (platform && user.platformPermissions?.[platform]?.includes(perm)) {
        return true;
      }
      return user.permissions?.includes(perm) || false;
    });
  };

  const filteredNav: NavItem[] = useMemo(() => {
    return sidebarNavigation
      .map((item) => {
        if (!item.subItems) return item;
        const visibleSubs = item.subItems.filter((s) =>
          canAccessRoute(s.url),
        );
        if (visibleSubs.length === 0) return { ...item, subItems: [] };
        return { ...item, subItems: visibleSubs };
      })
      .filter((item) => {
        if (!item.subItems) return true;
        return item.subItems.length > 0;
      });
  }, [session]);

  // Ítem activo derivado de la URL: coincidencia exacta o por prefijo (`url/`),
  // quedándose con la más larga para que /page/dashboard/attendance marque
  // "Dashboard" y /page/conciliacion/campana marque "Campaña" y no "Resumen".
  const activeSubsection = useMemo(() => {
    let best: SubItem | undefined;
    for (const item of filteredNav) {
      for (const sub of item.subItems ?? []) {
        const match = pathname === sub.url || pathname.startsWith(sub.url + "/");
        if (match && (!best || sub.url.length > best.url.length)) best = sub;
      }
    }
    return best?.id ?? "";
  }, [filteredNav, pathname]);

  const activeSectionId = useMemo(
    () => filteredNav.find((i) => i.subItems?.some((s) => s.id === activeSubsection))?.id,
    [filteredNav, activeSubsection],
  );

  // Acordeón (un solo grupo abierto, como antes). `undefined` = el usuario no ha
  // tocado nada y se abre el grupo de la ruta actual; `null` = lo cerró a mano.
  const [manualSection, setManualSection] = useState<string | null | undefined>(undefined);
  const openSectionId = manualSection === undefined ? activeSectionId : manualSection;

  const toggleSection = (sectionId: string) =>
    setManualSection(openSectionId === sectionId ? null : sectionId);

  const handleSubsectionClick = () => {
    // Al navegar se vuelve al modo automático para que quede abierto el grupo destino
    setManualSection(undefined);
    setOpenMobile(false);
  };

  const user = {
    name: session?.user?.name ?? "Usuario",
    title: "Tecnologías de la Información (TI)",
    avatar: undefined,
    initials: (
      session?.user?.name
        ?.split(" ")
        .map((n) => n[0])
        .join("") || "US"
    )
      .slice(0, 2)
      .toUpperCase(),
  };

  return (
    <Sidebar className="bg-sidebar border-r border-sidebar-border transition-colors duration-300">
      <SidebarHeader className="flex justify-center py-4">
        <Button
          variant="ghost"
          size="icon"
          className="h-10 w-10 rounded-full bg-background text-primary hover:bg-muted"
          asChild
        >
          <Link href="/page/profile" onClick={() => setOpenMobile(false)}>
            <Avatar className="h-8 w-8">
              <AvatarImage
                src={user.avatar}
                alt={user.name}
              />
              <AvatarFallback className="bg-primary text-primary-foreground">
                {user.initials}
              </AvatarFallback>
            </Avatar>
            <span className="sr-only">Profile</span>
          </Link>
        </Button>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            {status === "loading" ? (
              <div className="px-3 py-2 text-sm text-muted-foreground">
                Cargando menú…
              </div>
            ) : (
              <SidebarMenu>
                {filteredNav.map((item) => (
                  <SidebarMenuItem key={item.id}>
                    {item.subItems ? (
                      <div className="w-full">
                        <button
                          onClick={() => toggleSection(item.id)}
                          className="flex w-full items-center justify-between rounded-md p-2 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-all duration-200"
                        >
                          <div className="flex items-center gap-2">
                            <item.icon className="h-4 w-4" />
                            <span className="font-medium">{item.title}</span>
                          </div>
                          <ChevronDown
                            className={`h-4 w-4 transition-transform duration-200 ${
                              openSectionId === item.id
                                ? "rotate-0"
                                : "-rotate-90"
                            }`}
                          />
                        </button>

                        <div
                          className={`overflow-hidden transition-all duration-300 ease-in-out ${
                            openSectionId === item.id
                              ? "max-h-96 opacity-100"
                              : "max-h-0 opacity-0"
                          }`}
                        >
                          <SidebarMenuSub>
                            {item.subItems.map((subItem) => (
                              <SidebarMenuSubItem key={subItem.id}>
                                <SidebarMenuSubButton
                                  asChild
                                  isActive={activeSubsection === subItem.id}
                                  className={`text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-all duration-200 ${
                                    activeSubsection === subItem.id
                                      ? "font-medium"
                                      : ""
                                  }`}
                                >
                                  <Link
                                    href={subItem.url}
                                    onClick={handleSubsectionClick}
                                  >
                                    {subItem.title}
                                  </Link>
                                </SidebarMenuSubButton>
                              </SidebarMenuSubItem>
                            ))}
                          </SidebarMenuSub>
                        </div>
                      </div>
                    ) : item.id === "logout" ? (
                      <SidebarMenuButton
                        onClick={() => {
                          setOpenMobile(false);
                          signOut({ callbackUrl: "/page/login" });
                        }}
                        className="flex items-center gap-2 rounded-md p-2 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-all duration-200"
                      >
                        <item.icon className="h-4 w-4" />
                        <span>{item.title}</span>
                      </SidebarMenuButton>
                    ) : (
                      <Link
                        href={item.url as string}
                        onClick={() => setOpenMobile(false)}
                        className="flex items-center gap-2 rounded-md p-2 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-all duration-200"
                      >
                        <item.icon className="h-4 w-4" />
                        <span>{item.title}</span>
                      </Link>
                    )}
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            )}
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
