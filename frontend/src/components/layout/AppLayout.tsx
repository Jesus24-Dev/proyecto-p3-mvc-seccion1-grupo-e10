import { useMemo, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  Banknote,
  Bell,
  BookUser,
  Boxes,
  Building2,
  CircleHelp,
  Cog,
  LayoutDashboard,
  LogOut,
  Mail,
  KanbanSquare,
  Menu,
  MessageCircle,
  Moon,
  Network,
  FileBarChart2,
  Package,
  PanelLeft,
  ScrollText,
  ShieldCheck,
  Settings,
  Sun,
  Tag,
  Users,
  Workflow,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { isNetworkAdmin, isSuperAdmin, roleLabel } from "@/lib/roles";
import { useActiveAgency } from "@/context/AgencyContext";
import { AgencySwitcher } from "@/components/layout/AgencySwitcher";
import { useOnboarding } from "@/hooks/useOnboarding";
import { NotificationBell } from "@/components/layout/NotificationBell";

// Identificadores data-tour de los ítems del menú que usa el recorrido guiado.
const NAV_TOUR_IDS: Record<string, string> = {
  "/admin/orders": "nav-orders",
  "/admin/pipeline": "nav-pipeline",
  "/admin/contacts": "nav-contacts",
  "/admin/automations": "nav-automations",
};

// Orden de los grupos del menú lateral.
const NAV_GROUPS = [
  "General",
  "Operaciones",
  "CRM",
  "Análisis",
  "Administración",
] as const;

const navigationItems = [
  { to: "/admin", label: "Inicio", icon: LayoutDashboard, end: true, group: "General" },
  { to: "/admin/orders", label: "Envíos", icon: Package, group: "Operaciones" },
  { to: "/admin/packages", label: "Paquetes", icon: Boxes, group: "Operaciones" },
  { to: "/admin/pipeline", label: "Pipeline", icon: KanbanSquare, group: "Operaciones" },
  { to: "/admin/payments", label: "Transacciones", icon: Banknote, group: "Operaciones" },
  { to: "/admin/contacts", label: "Contactos", icon: BookUser, group: "CRM" },
  { to: "/admin/conversations", label: "Correos enviados", icon: MessageCircle, group: "CRM" },
  { to: "/admin/automations", label: "Automatizaciones", icon: Workflow, group: "CRM" },
  { to: "/admin/tags", label: "Etiquetas", icon: Tag, group: "CRM" },
  { to: "/admin/templates", label: "Plantillas", icon: Mail, group: "CRM" },
  { to: "/admin/reports", label: "Reportes", icon: FileBarChart2, group: "Análisis" },
  { to: "/admin/notifications", label: "Notificaciones", icon: Bell, group: "Análisis" },
  { to: "/admin/audit", label: "Auditoría", icon: ScrollText, group: "Análisis" },
  { to: "/admin/users", label: "Usuarios", icon: Users, group: "Administración" },
  { to: "/admin/agencies", label: "Agencias", icon: Building2, group: "Administración" },
  { to: "/admin/roles", label: "Roles y permisos", icon: ShieldCheck, group: "Administración" },
  { to: "/admin/diagram", label: "Diagrama del modelo", icon: Network, group: "Administración" },
  { to: "/admin/configuration", label: "Configuración", icon: Cog, group: "Administración" },
];

function BrandMark({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <div
      className={cn(
        "flex h-16 items-center gap-2.5",
        collapsed ? "justify-center px-0" : "px-5",
      )}
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <Package className="size-4.5" aria-hidden="true" />
      </span>
      {!collapsed && (
        <span className="text-lg font-medium tracking-tight">
          Dr Logistics
        </span>
      )}
    </div>
  );
}

// Recursos de RED (ADMIN o SUPERADMIN): usuarios, agencias, auditoría.
const NETWORK_ADMIN_PATHS = new Set([
  "/admin/users",
  "/admin/agencies",
  "/admin/audit",
]);
// Solo SUPERADMIN: roles y permisos, diagrama del modelo, configuración.
const SUPERADMIN_ONLY_PATHS = new Set([
  "/admin/roles",
  "/admin/diagram",
  "/admin/configuration",
]);
// Herramientas por subcuenta: solo tienen sentido con una subcuenta activa
// (en "Todas las agencias" se ocultan). Las etiquetas son un catálogo por sede.
const SUBACCOUNT_ONLY_PATHS = new Set(["/admin/tags"]);

function NavigationList({
  onNavigate,
  collapsed = false,
  hiddenPaths,
}: {
  onNavigate?: () => void;
  collapsed?: boolean;
  hiddenPaths: Set<string>;
}) {
  return (
    <nav aria-label="Secciones del panel" className="flex flex-col gap-1 px-3">
      {NAV_GROUPS.map((group) => {
        const items = navigationItems.filter(
          (item) => item.group === group && !hiddenPaths.has(item.to),
        );
        if (items.length === 0) {
          return null;
        }
        return (
          <div key={group} className="flex flex-col gap-1">
            {/* Encabezado del grupo (o separador cuando está colapsado). */}
            {group !== "General" &&
              (collapsed ? (
                <div
                  className="mx-2 my-1.5 border-t border-sidebar-border/60"
                  aria-hidden="true"
                />
              ) : (
                <p className="px-4 pt-3 pb-1 text-[11px] font-semibold tracking-wide text-sidebar-foreground/45 uppercase">
                  {group}
                </p>
              ))}
            {items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                data-tour={NAV_TOUR_IDS[item.to]}
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    "group/nav relative flex h-10 items-center gap-3 rounded-full text-sm font-medium text-sidebar-foreground/75 transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
                    collapsed ? "justify-center px-0" : "px-4",
                    // El resaltado activo usa el color de marca de la subcuenta.
                    isActive &&
                      "bg-primary/10 font-semibold text-primary hover:bg-primary/15 hover:text-primary",
                  )
                }
              >
                <item.icon className="size-4.5 shrink-0" aria-hidden="true" />
                {!collapsed && item.label}
                {collapsed && (
                  <>
                    <span className="sr-only">{item.label}</span>
                    <span
                      role="tooltip"
                      className="pointer-events-none absolute top-1/2 left-full z-50 ml-2.5 -translate-y-1/2 translate-x-1 scale-95 rounded-md bg-popover px-2.5 py-1 text-xs font-medium whitespace-nowrap text-popover-foreground opacity-0 shadow-md ring-1 ring-foreground/10 transition-[opacity,transform] duration-150 group-hover/nav:translate-x-0 group-hover/nav:scale-100 group-hover/nav:opacity-100 group-focus-visible/nav:translate-x-0 group-focus-visible/nav:scale-100 group-focus-visible/nav:opacity-100 motion-reduce:transition-none"
                    >
                      {item.label}
                    </span>
                  </>
                )}
              </NavLink>
            ))}
          </div>
        );
      })}
    </nav>
  );
}

const SIDEBAR_COLLAPSED_KEY = "dr-logistics-sidebar-collapsed";

/** Rutas que aprovechan todo el ancho de la pantalla. */
const FULL_BLEED_PREFIXES = ["/admin/conversations", "/admin/automations"];

export function AppLayout() {
  const { session, logout } = useAuth();
  const { mode, toggleMode } = useTheme();
  const { activeAgencyId } = useActiveAgency();
  const location = useLocation();
  const startTour = useOnboarding(session?.user.id);

  // Rutas ocultas del menú según rol y vista activa.
  const hiddenNavPaths = useMemo(() => {
    const role = session?.user.role;
    const inSubaccount = Boolean(activeAgencyId);
    const hidden = new Set<string>();
    // Recursos de red: solo ADMIN/SUPERADMIN y solo en "Todas las agencias".
    if (inSubaccount || !isNetworkAdmin(role)) {
      NETWORK_ADMIN_PATHS.forEach((path) => hidden.add(path));
    }
    // Roles, diagrama y configuración: solo SUPERADMIN (y no en subcuenta).
    if (inSubaccount || !isSuperAdmin(role)) {
      SUPERADMIN_ONLY_PATHS.forEach((path) => hidden.add(path));
    }
    // Herramientas por subcuenta (etiquetas): ocultas en la vista agregada.
    if (!inSubaccount) {
      SUBACCOUNT_ONLY_PATHS.forEach((path) => hidden.add(path));
    }
    return hidden;
  }, [session?.user.role, activeAgencyId]);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(
    () =>
      typeof window !== "undefined" &&
      window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1",
  );

  function toggleCollapsed() {
    setIsCollapsed((current) => {
      const next = !current;
      window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
      return next;
    });
  }

  const isFullBleed = FULL_BLEED_PREFIXES.some((prefix) =>
    location.pathname.startsWith(prefix),
  );

  const currentItem = [...navigationItems]
    .reverse()
    .find((item) =>
      item.end
        ? location.pathname === item.to
        : location.pathname.startsWith(item.to),
    );

  const email = session?.user.email ?? "";
  const initials = email.slice(0, 2).toUpperCase();

  return (
    <div className="flex min-h-svh bg-background">
      <aside
        data-tour="sidebar"
        className={cn(
          "sticky top-0 hidden h-svh shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 md:flex",
          isCollapsed ? "w-16" : "w-60",
        )}
      >
        <BrandMark collapsed={isCollapsed} />
        <div className="min-h-0 flex-1 overflow-y-auto py-3">
          <NavigationList
            collapsed={isCollapsed}
            hiddenPaths={hiddenNavPaths}
          />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b px-4 md:px-8">
          <div className="flex items-center gap-2">
            <Sheet open={isMobileNavOpen} onOpenChange={setIsMobileNavOpen}>
              <SheetTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon"
                    className="md:hidden"
                    aria-label="Abrir navegación"
                  >
                    <Menu aria-hidden="true" />
                  </Button>
                }
              />
              <SheetContent side="left" className="w-72 p-0">
                <SheetTitle className="sr-only">Navegación</SheetTitle>
                <BrandMark />
                <div className="py-3">
                  <NavigationList
                    onNavigate={() => setIsMobileNavOpen(false)}
                    hiddenPaths={hiddenNavPaths}
                  />
                </div>
              </SheetContent>
            </Sheet>
            <h1 className="truncate text-lg font-medium tracking-tight md:sr-only">
              {currentItem?.label ?? "Panel"}
            </h1>
            <Button
              variant="ghost"
              size="icon"
              className="hidden md:inline-flex"
              aria-label={
                isCollapsed ? "Expandir navegación" : "Colapsar navegación"
              }
              onClick={toggleCollapsed}
            >
              <PanelLeft aria-hidden="true" />
            </Button>
            <div className="hidden md:block" data-tour="agency-switcher">
              <AgencySwitcher />
            </div>
          </div>

          <div className="flex items-center gap-1">
          <span className="inline-flex" data-tour="notifications">
            <NotificationBell />
          </span>
          <Button
            variant="ghost"
            size="icon"
            data-tour="theme-toggle"
            aria-label={mode === "dark" ? "Modo claro" : "Modo oscuro"}
            onClick={toggleMode}
          >
            {mode === "dark" ? (
              <Sun aria-hidden="true" />
            ) : (
              <Moon aria-hidden="true" />
            )}
          </Button>

          <Button
            variant="ghost"
            size="icon"
            data-tour="tour-button"
            title="Recorrido guiado"
            aria-label="Recorrido guiado"
            onClick={startTour}
          >
            <CircleHelp aria-hidden="true" />
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <button
                  type="button"
                  data-tour="profile-menu"
                  aria-label={`Cuenta: ${email}`}
                  className="flex size-9 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary transition-colors outline-none hover:bg-primary/15 focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {initials}
                </button>
              }
            />
            <DropdownMenuContent align="end" className="min-w-56">
              <DropdownMenuGroup>
                <DropdownMenuLabel>
                  <div className="grid gap-0.5">
                    <span className="truncate font-medium">{email}</span>
                    <span className="text-xs font-normal text-muted-foreground">
                      {session ? roleLabel(session.user.role) : ""}
                    </span>
                  </div>
                </DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem render={<NavLink to="/admin/settings" />}>
                <Settings aria-hidden="true" />
                Ajustes de cuenta
              </DropdownMenuItem>
              <DropdownMenuItem onClick={logout}>
                <LogOut aria-hidden="true" />
                Cerrar sesión
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          </div>
        </header>

        <main
          className={cn(
            "flex flex-1 flex-col",
            isFullBleed ? "px-4 py-4 md:px-6 md:py-5" : "px-4 py-6 md:px-8 md:py-8",
          )}
        >
          <div className="flex w-full flex-1 flex-col">

            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
