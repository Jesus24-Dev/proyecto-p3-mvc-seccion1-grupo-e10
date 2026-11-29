// Datos del diagrama entidad-relación: tablas, relaciones y la posición
// fija de cada tabla dentro de su dominio. Se mantiene a mano para reflejar
// el esquema de Prisma; el layout NO es automático: cada coordenada está
// pensada para que las aristas sean cortas y casi no se crucen.

export type FieldKey = "PK" | "FK" | "UK";
export type ErField = { name: string; type: string; key?: FieldKey };

export type DomainId =
  | "identidad"
  | "agencias"
  | "logistica"
  | "pagos"
  | "crm"
  | "automatizaciones"
  | "sistema";

export type Domain = {
  id: DomainId;
  label: string;
  /** Tono OKLCH del acento. El croma 0 del dominio "sistema" lo vuelve neutro. */
  hue: number;
  chroma: number;
};

export const DOMAINS: Record<DomainId, Domain> = {
  identidad: { id: "identidad", label: "Identidad y acceso", hue: 255, chroma: 0.14 },
  agencias: { id: "agencias", label: "Red de agencias", hue: 190, chroma: 0.11 },
  logistica: { id: "logistica", label: "Logística", hue: 65, chroma: 0.14 },
  pagos: { id: "pagos", label: "Pagos", hue: 150, chroma: 0.14 },
  crm: { id: "crm", label: "CRM", hue: 335, chroma: 0.14 },
  automatizaciones: {
    id: "automatizaciones",
    label: "Automatizaciones",
    hue: 295,
    chroma: 0.14,
  },
  sistema: { id: "sistema", label: "Configuración", hue: 260, chroma: 0.02 },
};

/** Color de acento de un dominio (lightness media: legible en claro y oscuro). */
export function accentOf(domain: Domain): string {
  return `oklch(0.62 ${domain.chroma} ${domain.hue})`;
}

// --- Dimensiones del nodo (se usan para calcular alturas y los clusters) ---
export const NODE_WIDTH = 272;
export const HEADER_HEIGHT = 38;
export const ROW_HEIGHT = 24;
export const BODY_PADDING = 8;

export function nodeHeight(rows: number): number {
  return HEADER_HEIGHT + rows * ROW_HEIGHT + BODY_PADDING;
}

export type ErTable = {
  id: string;
  domain: DomainId;
  fields: ErField[];
  x: number;
  y: number;
};

const f = (name: string, type: string, key?: FieldKey): ErField => ({
  name,
  type,
  key,
});

// Columnas del layout (ancho de nodo + 120 px de aire para las etiquetas).
const C0 = 0;
const C1 = 392;
const C2 = 784;
const C3 = 1176;

export const TABLES: ErTable[] = [
  // --- Identidad y acceso ---
  {
    id: "users",
    domain: "identidad",
    x: C1,
    y: 0,
    fields: [
      f("id", "string", "PK"),
      f("email", "string", "UK"),
      f("role", "roles"),
      f("email_verified", "boolean"),
    ],
  },
  {
    id: "agency_members",
    domain: "identidad",
    x: C1,
    y: 200,
    fields: [
      f("id", "string", "PK"),
      f("role", "agency_role"),
      f("agency_id", "string", "FK"),
      f("user_id", "string", "FK"),
    ],
  },
  {
    id: "notifications",
    domain: "identidad",
    x: C0,
    y: 0,
    fields: [
      f("id", "string", "PK"),
      f("kind", "notification_kind"),
      f("title", "string"),
      f("read", "boolean"),
    ],
  },
  {
    id: "audit_logs",
    domain: "identidad",
    x: C0,
    y: 180,
    fields: [
      f("id", "string", "PK"),
      f("action", "string"),
      f("entity", "string"),
      f("user_email", "string"),
    ],
  },
  {
    id: "users_information",
    domain: "identidad",
    x: C1,
    y: 400,
    fields: [
      f("id", "string", "PK"),
      f("first_name", "string"),
      f("last_name", "string"),
      f("document_id", "string"),
      f("agency_id", "string", "FK"),
      f("deleted_at", "datetime"),
    ],
  },

  // --- Red de agencias ---
  {
    id: "agencies",
    domain: "agencias",
    x: C2,
    y: 60,
    fields: [
      f("id", "string", "PK"),
      f("name", "string"),
      f("location", "string"),
      f("latitude", "float"),
      f("longitude", "float"),
      f("is_active", "boolean"),
    ],
  },
  {
    id: "tags",
    domain: "agencias",
    x: C3,
    y: 0,
    fields: [
      f("id", "string", "PK"),
      f("name", "string"),
      f("color", "string"),
      f("agency_id", "string", "FK"),
    ],
  },
  {
    id: "email_templates",
    domain: "agencias",
    x: C3,
    y: 160,
    fields: [
      f("id", "string", "PK"),
      f("name", "string"),
      f("agency_id", "string", "FK"),
    ],
  },
  {
    id: "email_domains",
    domain: "agencias",
    x: C3,
    y: 320,
    fields: [
      f("id", "string", "PK"),
      f("domain", "string"),
      f("status", "email_domain_status"),
      f("agency_id", "string", "FK"),
    ],
  },

  // --- Logística ---
  {
    id: "package_events",
    domain: "logistica",
    x: C3,
    y: 700,
    fields: [
      f("id", "string", "PK"),
      f("status", "package_status"),
      f("note", "string"),
      f("package_id", "string", "FK"),
      f("agency_id", "string", "FK"),
    ],
  },
  {
    id: "orders",
    domain: "logistica",
    x: C2,
    y: 700,
    fields: [
      f("id", "string", "PK"),
      f("amount", "float"),
      f("status", "transfer_status"),
      f("origin_agency_id", "string", "FK"),
      f("destination_agency_id", "string", "FK"),
    ],
  },
  {
    id: "packages",
    domain: "logistica",
    x: C2,
    y: 930,
    fields: [
      f("id", "string", "PK"),
      f("tracking_code", "string", "UK"),
      f("status", "package_status"),
      f("stage_id", "string", "FK"),
      f("contact_id", "string", "FK"),
      f("order_id", "string", "FK"),
      f("deleted_at", "datetime"),
    ],
  },
  {
    id: "pipeline_stages",
    domain: "logistica",
    x: C3,
    y: 954,
    fields: [
      f("id", "string", "PK"),
      f("name", "string"),
      f("position", "int"),
      f("is_system", "boolean"),
      f("status", "package_status"),
    ],
  },

  // --- Pagos ---
  {
    id: "transactions",
    domain: "pagos",
    x: C1,
    y: 700,
    fields: [
      f("id", "string", "PK"),
      f("reference", "string"),
      f("amount", "float"),
      f("status", "payment_status"),
      f("method", "payment_method"),
      f("kind", "payment_kind"),
      f("contact_id", "string", "FK"),
      f("deleted_at", "datetime"),
    ],
  },

  // --- CRM ---
  {
    id: "client_notes",
    domain: "crm",
    x: C0,
    y: 700,
    fields: [
      f("id", "string", "PK"),
      f("kind", "note_kind"),
      f("body", "string"),
      f("contact_id", "string", "FK"),
    ],
  },

  // --- Automatizaciones ---
  {
    id: "automations",
    domain: "automatizaciones",
    x: C0,
    y: 1060,
    fields: [
      f("id", "string", "PK"),
      f("name", "string"),
      f("folder", "string"),
      f("is_active", "boolean"),
    ],
  },
  {
    id: "automation_runs",
    domain: "automatizaciones",
    x: C1,
    y: 1060,
    fields: [
      f("id", "string", "PK"),
      f("status", "automation_run_status"),
      f("automation_id", "string", "FK"),
      f("contact_id", "string", "FK"),
    ],
  },
  {
    id: "automation_run_events",
    domain: "automatizaciones",
    x: C1,
    y: 1240,
    fields: [
      f("id", "string", "PK"),
      f("result", "automation_event_result"),
      f("run_id", "string", "FK"),
    ],
  },

  // --- Configuración (sin relaciones) ---
  {
    id: "app_roles",
    domain: "sistema",
    x: C2,
    y: 1240,
    fields: [
      f("id", "string", "PK"),
      f("name", "string", "UK"),
      f("is_system", "boolean"),
    ],
  },
  {
    id: "smart_lists",
    domain: "sistema",
    x: C2 + 292,
    y: 1240,
    fields: [
      f("id", "string", "PK"),
      f("name", "string"),
      f("conditions", "json"),
    ],
  },
  {
    id: "system_config",
    domain: "sistema",
    x: C2 + 584,
    y: 1240,
    fields: [f("id", "string", "PK"), f("company_name", "string")],
  },
];

/** Lado del nodo. Sufijo "-a" (25 %) o "-b" (75 %): segundo y tercer punto de anclaje. */
export type Side = "t" | "b" | "l" | "r" | "l-a" | "l-b" | "r-a" | "r-b";

export type ErRelation = {
  /** Tabla del lado "1". */
  from: string;
  to: string;
  fromSide: Side;
  toSide: Side;
  label: string;
  /** Cardinalidad compacta: 1:1 o 1:N. */
  card: "1:1" | "1:N";
  /** Posición (0-1) del tramo intermedio de la arista escalonada. */
  step?: number;
  /** Separación mínima respecto al nodo cuando ambos lados son iguales. */
  offset?: number;
  /** Desplazamiento vertical (px) de la etiqueta respecto al punto medio. */
  labelDy?: number;
};

export const RELATIONS: ErRelation[] = [
  { from: "users", to: "users_information", fromSide: "l-a", toSide: "l-a", label: "ficha", card: "1:1", offset: 30 },
  { from: "users", to: "agencies", fromSide: "r-a", toSide: "l-a", label: "posee", card: "1:N", step: 0.4 },
  { from: "users", to: "orders", fromSide: "r-b", toSide: "l", label: "crea", card: "1:N", step: 0.6 },
  { from: "users", to: "agency_members", fromSide: "b", toSide: "t", label: "membresías", card: "1:N" },
  { from: "agencies", to: "agency_members", fromSide: "l", toSide: "r", label: "miembros", card: "1:N", step: 0.25 },
  { from: "agencies", to: "users_information", fromSide: "l-b", toSide: "r", label: "contactos", card: "1:N", step: 0.4 },
  { from: "agencies", to: "orders", fromSide: "b", toSide: "t", label: "origen/destino", card: "1:N" },
  { from: "agencies", to: "package_events", fromSide: "b", toSide: "t", label: "checkpoints", card: "1:N", step: 0.85 },
  { from: "agencies", to: "tags", fromSide: "r", toSide: "l", label: "catálogo", card: "1:N" },
  { from: "agencies", to: "email_templates", fromSide: "r", toSide: "l", label: "plantillas", card: "1:N" },
  { from: "agencies", to: "email_domains", fromSide: "r", toSide: "l", label: "dominios", card: "1:N" },
  { from: "users_information", to: "packages", fromSide: "r", toSide: "l", label: "destinatario", card: "1:N", step: 0.72, labelDy: 70 },
  { from: "users_information", to: "transactions", fromSide: "b", toSide: "t", label: "reporta", card: "1:N" },
  { from: "users_information", to: "client_notes", fromSide: "l", toSide: "r", label: "notas", card: "1:N", step: 0.35 },
  { from: "users_information", to: "automation_runs", fromSide: "l-b", toSide: "t", label: "inscripciones", card: "1:N", offset: 70 },
  { from: "orders", to: "packages", fromSide: "b", toSide: "t", label: "transporta", card: "1:N" },
  { from: "orders", to: "transactions", fromSide: "l-a", toSide: "r", label: "cubre", card: "1:N" },
  { from: "pipeline_stages", to: "packages", fromSide: "l", toSide: "r", label: "etapa", card: "1:N" },
  { from: "packages", to: "package_events", fromSide: "r-a", toSide: "l", label: "recorrido", card: "1:N" },
  { from: "packages", to: "transactions", fromSide: "l-a", toSide: "r-b", label: "pagos", card: "1:N" },
  { from: "automations", to: "automation_runs", fromSide: "r", toSide: "l", label: "ejecuciones", card: "1:N" },
  { from: "automation_runs", to: "automation_run_events", fromSide: "b", toSide: "t", label: "pasos", card: "1:N" },
];
