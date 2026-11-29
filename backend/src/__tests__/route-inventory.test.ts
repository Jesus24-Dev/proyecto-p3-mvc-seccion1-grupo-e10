import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import "./helpers/auth";

// Sin base de datos: el inventario solo recorre la pila de rutas, no ejecuta handlers.
vi.mock("../database/prisma", async () => (await import("./helpers/prisma")).prismaModule());

const { app } = await import("../app.js");
const auth = await import("../features/Auth/auth.middleware.js");

const AUTH_MIDDLEWARES = new Set<unknown>([
  auth.requireAuth,
  auth.requireAdmin,
  auth.requireAdminQueryToken,
  auth.requireNetworkAdmin,
  auth.requireSuperAdmin,
]);

type Layer = {
  name?: string;
  handle: ((...a: unknown[]) => unknown) & { stack?: Layer[] };
  route?: { path: string; methods: Record<string, boolean>; stack: Layer[] };
  matchers?: unknown[];
  path?: string;
  regexp?: RegExp;
  keys?: { name: string }[];
};
type RouteInfo = { method: string; path: string; protected: boolean };

// Express 5 no guarda el prefijo de app.use("/x", router). Se toman los prefijos
// literales de app.ts y se confirman con el matcher de la capa.
const appSource = readFileSync(fileURLToPath(new URL("../app.ts", import.meta.url)), "utf8");
const MOUNT_PREFIXES = [...appSource.matchAll(/app\.use\("(\/[^"]+)",/g)].map((m) => m[1] as string);

function mountPath(layer: Layer): string {
  const matcher = layer.matchers?.[0] as ((p: string) => unknown) | undefined;
  const hits = MOUNT_PREFIXES.filter((p) => matcher?.(p));
  if (hits.length !== 1) throw new Error(`No se pudo resolver el prefijo de un router (candidatos: ${hits})`);
  return hits[0] as string;
}

function walk(stack: Layer[], prefix: string, guarded: boolean, out: RouteInfo[]) {
  // `router.use(requireAdmin)` protege las rutas registradas DESPUÉS (orden de la pila).
  for (const layer of stack) {
    if (layer.route) {
      const routeGuarded =
        guarded || layer.route.stack.some((l) => AUTH_MIDDLEWARES.has(l.handle));
      for (const method of Object.keys(layer.route.methods)) {
        out.push({
          method: method.toUpperCase(),
          path: (prefix + layer.route.path).replace(/(.)\/$/, "$1"),
          protected: routeGuarded,
        });
      }
    } else if (layer.handle?.stack) {
      walk(layer.handle.stack, prefix + mountPath(layer), guarded, out);
    } else if (AUTH_MIDDLEWARES.has(layer.handle)) {
      guarded = true;
    }
  }
}

const routerStack = (app as unknown as { router: { stack: Layer[] } }).router.stack;
const routes: RouteInfo[] = [];
walk(routerStack, "", false, routes);

/** Rutas no-GET públicas a propósito. Cada una con el motivo. */
const PUBLIC_WRITE_ALLOWLIST: Record<string, string> = {
  "POST /auth/login": "credenciales en el cuerpo",
  "POST /auth/register": "alta pública de cuenta",
  "POST /auth/verify-email": "token de un solo uso enviado por correo",
  "POST /auth/resend-verification": "respuesta neutra, sin revelar si el correo existe",
  "POST /auth/forgot-password": "respuesta neutra; el token solo viaja por correo",
  "POST /auth/reset-password": "token de un solo uso enviado por correo",
  "POST /auth/magic-link": "respuesta neutra; el enlace solo viaja por correo",
  "POST /auth/magic-login": "token de un solo uso enviado por correo",
  "POST /hooks/automations/:id":
    "webhook entrante; el id del flujo es el secreto compartido (ver automation.routes.ts)",
};

/** GET públicos a propósito. Cada uno con el motivo. */
const PUBLIC_GET_ALLOWLIST: Record<string, string> = {
  "GET /": "health check",
  "GET /tracking/orders/:token": "envío compartido por enlace; respuesta sin PII",
  "GET /tracking/:code": "rastreo público; respuesta sin PII",
  "GET /uploads/images/*path": "las etiquetas <img> no envían Bearer; pathname aleatorio",
};

const key = (r: RouteInfo) => `${r.method} ${r.path}`;
const list = (rs: RouteInfo[]) => rs.map((r) => `  - ${key(r)}`).join("\n");

describe("inventario de rutas", () => {
  it("encuentra rutas (el recorrido de la pila funciona)", () => {
    expect(routes.length).toBeGreaterThan(50);
    expect(routes.some((r) => key(r) === "POST /orders")).toBe(true);
  });

  it("toda ruta POST/PUT/PATCH/DELETE exige autenticación salvo la lista pública", () => {
    const offenders = routes.filter(
      (r) => r.method !== "GET" && !r.protected && !(key(r) in PUBLIC_WRITE_ALLOWLIST),
    );
    expect(offenders, `Rutas de escritura SIN auth:\n${list(offenders)}`).toEqual([]);
  });

  it("los GET públicos son solo los de la lista", () => {
    const offenders = routes.filter(
      (r) => r.method === "GET" && !r.protected && !(key(r) in PUBLIC_GET_ALLOWLIST),
    );
    expect(offenders, `GET públicos fuera de la lista:\n${list(offenders)}`).toEqual([]);
  });

  it("las listas públicas no tienen entradas obsoletas", () => {
    const all = new Set(routes.map(key));
    const stale = [...Object.keys(PUBLIC_WRITE_ALLOWLIST), ...Object.keys(PUBLIC_GET_ALLOWLIST)].filter(
      (k) => !all.has(k),
    );
    expect(stale, `Entradas que ya no existen:\n${stale.join("\n")}`).toEqual([]);
  });
});
