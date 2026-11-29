import {
  package_status,
  payment_kind,
  payment_method,
  payment_status,
  transfer_status,
} from "../../generated/prisma/enums";
import { userInformationSeedData } from "./fixtures.js";

/**
 * Generador determinista (PRNG con semilla fija) de los datos de demostración.
 * Todas las fechas se calculan RELATIVAS al momento actual (anclado a la hora
 * en curso), de modo que los tableros siempre muestren los últimos ~6 meses.
 */

const HOUR_MS = 60 * 60 * 1000;
const MIN_MS = 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const PERIOD_COUNT = 6;
const PERIOD_DAYS = 30.5;
const SPAN_DAYS = PERIOD_COUNT * PERIOD_DAYS; // ~183 días (6 meses)
const SEED = 20261129;

/** Correo de los contactos generados (permite reconocerlos y limpiarlos). */
export const DEMO_CONTACT_DOMAIN = "@clientes.drlogistics.local";
export const DEMO_CONTACT_PASSWORD = "Cliente123*";

export type DemoContact = {
  email: string;
  isFixture: boolean;
  first_name: string;
  last_name: string;
  document_id: string;
  phone: string;
  address: string;
  birthday: Date;
  created_at: Date;
  agencyName: string;
  tags: string[];
};

export type DemoOrder = {
  id: string;
  contactEmail: string;
  originAgencyName: string;
  destinationAgencyName: string;
  date_received: Date;
  date_arrived: Date;
  description: string;
  amount: number;
  status: transfer_status;
};

export type DemoPackage = {
  id: string;
  orderId: string;
  contactEmail: string;
  tracking_code: string;
  description: string;
  weight_kg: number;
  dimensions: string;
  status: package_status;
  created_at: Date;
};

export type DemoEvent = {
  packageId: string;
  status: package_status;
  note: string;
  agencyName: string;
  created_at: Date;
};

export type DemoPayment = {
  contactEmail: string;
  orderId: string;
  packageId: string | null;
  reference: string;
  bank: string;
  amount: number;
  status: payment_status;
  method: payment_method;
  kind: payment_kind;
  paid_at: Date;
  validated_at: Date | null;
  note: string;
};

export type DemoDataset = {
  anchor: Date;
  contacts: DemoContact[];
  orders: DemoOrder[];
  packages: DemoPackage[];
  events: DemoEvent[];
  payments: DemoPayment[];
};

// ---------------------------------------------------------------- PRNG

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeRng(seed: number) {
  const next = mulberry32(seed);
  const float = (min: number, max: number) => min + next() * (max - min);
  const int = (min: number, max: number) => Math.floor(float(min, max + 1));
  const pick = <T>(items: readonly T[]): T => items[int(0, items.length - 1)] as T;
  const weighted = <T>(entries: ReadonlyArray<readonly [T, number]>): T => {
    const total = entries.reduce((sum, [, w]) => sum + w, 0);
    let roll = next() * total;
    for (const [value, weight] of entries) {
      roll -= weight;
      if (roll < 0) return value;
    }
    return (entries[entries.length - 1] as readonly [T, number])[0];
  };
  const chance = (p: number) => next() < p;
  const hex = (len: number) =>
    Array.from({ length: len }, () => int(0, 15).toString(16)).join("");
  const uuid = () => {
    const h = hex(32).split("");
    h[12] = "4";
    h[16] = "89ab"[int(0, 3)] as string;
    const s = h.join("");
    return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
  };
  const shuffle = <T>(items: readonly T[]): T[] => {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
      const j = int(0, i);
      [out[i], out[j]] = [out[j] as T, out[i] as T];
    }
    return out;
  };
  return { next, float, int, pick, weighted, chance, hex, uuid, shuffle };
}

type Rng = ReturnType<typeof makeRng>;

// ---------------------------------------------------------------- catálogos

const AGENCY_CITY: Record<string, string> = {
  "Caracas Central": "Caracas",
  "Valencia Centro": "Valencia",
  "Maracaibo Norte": "Maracaibo",
};

const AGENCY_STREETS: Record<string, string[]> = {
  "Caracas Central": [
    "Los Palos Grandes", "Chacao", "El Cafetal", "La Candelaria", "Sabana Grande",
    "Los Chaguaramos", "El Paraíso", "La Urbina", "Altamira", "Las Mercedes",
  ],
  "Valencia Centro": [
    "Naguanagua", "El Viñedo", "Prebo", "La Isabelica", "Trigal Norte",
    "San Blas", "Los Sauces", "Guacara", "Mañongo", "Camoruco",
  ],
  "Maracaibo Norte": [
    "La Lago", "Bella Vista", "Tierra Negra", "Cecilio Acosta", "Paraíso",
    "Santa Lucía", "Delicias Norte", "Valle Frío", "Cañada Honda", "San Francisco",
  ],
};

const AGENCY_TAGS: Record<string, string[]> = {
  "Caracas Central": ["vip", "moroso"],
  "Valencia Centro": ["frecuente"],
  "Maracaibo Norte": ["mayorista"],
};

const FIRST_NAMES = [
  "Carlos", "María", "José", "Andrea", "Luis", "Daniela", "Miguel", "Valentina",
  "Jesús", "Gabriela", "Rafael", "Yelitza", "Alejandro", "Carolina", "Ángel",
  "Mariana", "Pedro", "Rosa", "Eduardo", "Génesis", "Wilmer", "Karina", "Henry",
  "Yoselin", "Néstor", "Patricia", "Oswaldo", "Ligia",
];
const LAST_NAMES = [
  "Rodríguez", "González", "Pérez", "Hernández", "García", "Martínez", "Ramírez",
  "Torres", "Díaz", "Rivas", "Mendoza", "Blanco", "Colmenares", "Sánchez",
  "Álvarez", "Briceño", "Medina", "Fernández", "Paredes", "Urdaneta", "Montilla",
  "Cordero", "Villalobos", "Ferrer", "Salazar", "Arias", "Quintero", "Ortega",
];
const BUSINESSES: Array<[string, string]> = [
  ["Ferretería", "El Tornillo C.A."],
  ["Inversiones", "Andina 2020 C.A."],
  ["Distribuidora", "La Esperanza C.A."],
  ["Repuestos", "Moto Express C.A."],
];

const BANKS = ["Banesco", "Mercantil", "Banco de Venezuela", "Provincial", "BNC", "Bancamiga"];

type Category =
  | "motor" | "documentos" | "ropa" | "electronica" | "hogar"
  | "oficina" | "herramientas" | "juguetes" | "salud" | "varios";

type CatalogItem = {
  description: string;
  weight: [number, number];
  dims: [number, number, number];
  /** Cargo base adicional (valor declarado / manejo especial) en USD. */
  base: number;
};

const CATALOG: Record<Category, { titles: string[]; items: CatalogItem[] }> = {
  motor: {
    titles: [
      "Repuestos de moto para taller en {dest}",
      "Pedido de repuestos para motos con entrega en {dest}",
      "Piezas de reposición para mototaxis de {dest}",
    ],
    items: [
      { description: "Caja mediana con repuestos de moto", weight: [6, 12], dims: [40, 30, 25], base: 18 },
      { description: "Caja con repuestos de moto: filtros y pastillas de freno", weight: [2, 5], dims: [30, 25, 20], base: 12 },
      { description: "Caja con repuestos de moto: kit de arrastre y cadena", weight: [3, 6], dims: [35, 25, 15], base: 14 },
    ],
  },
  documentos: {
    titles: [
      "Documentos mercantiles a {dest}",
      "Contratos y documentos legales para notaría en {dest}",
      "Documentos de trámite (títulos y partidas) a {dest}",
    ],
    items: [
      { description: "Sobre con documentos mercantiles", weight: [0.2, 0.5], dims: [35, 25, 2], base: 4 },
      { description: "Sobre con documentos legales y contratos", weight: [0.3, 0.7], dims: [35, 25, 3], base: 5 },
    ],
  },
  ropa: {
    titles: [
      "Ropa y calzado para tienda en {dest}",
      "Encomienda de ropa de temporada a {dest}",
      "Calzado deportivo para cliente en {dest}",
    ],
    items: [
      { description: "Bulto de ropa y calzado", weight: [8, 16], dims: [60, 40, 35], base: 10 },
      { description: "Bolsa de ropa de temporada", weight: [3, 7], dims: [50, 35, 25], base: 6 },
      { description: "Zapatillas deportivas (2 pares)", weight: [2, 4], dims: [35, 25, 20], base: 8 },
    ],
  },
  electronica: {
    titles: [
      "Equipos electrónicos para cliente en {dest}",
      "Celulares y accesorios hacia {dest}",
      "Laptop y repuestos electrónicos a {dest}",
    ],
    items: [
      { description: "Teléfono celular nuevo en su caja", weight: [0.4, 0.9], dims: [20, 15, 8], base: 42 },
      { description: "Laptop para trabajo remoto", weight: [2, 3.5], dims: [42, 32, 10], base: 60 },
      { description: "Caja de repuestos electrónicos", weight: [4, 8], dims: [40, 30, 20], base: 30 },
    ],
  },
  hogar: {
    titles: [
      "Electrodomésticos pequeños para {dest}",
      "Encomienda de artículos del hogar a {dest}",
      "Electrodoméstico para regalo en {dest}",
    ],
    items: [
      { description: "Electrodoméstico pequeño (licuadora)", weight: [2.5, 4], dims: [30, 25, 40], base: 18 },
      { description: "Electrodoméstico (freidora de aire)", weight: [4, 6.5], dims: [40, 35, 40], base: 25 },
      { description: "Electrodoméstico (microondas)", weight: [11, 16], dims: [55, 45, 35], base: 30 },
    ],
  },
  oficina: {
    titles: [
      "Material de oficina corporativo para {dest}",
      "Resmas de papel para oficina en {dest}",
    ],
    items: [
      { description: "Resmas y material de oficina", weight: [8, 14], dims: [45, 32, 28], base: 8 },
      { description: "Caja de resmas de papel carta", weight: [10, 13], dims: [43, 30, 26], base: 8 },
    ],
  },
  herramientas: {
    titles: [
      "Herramientas industriales para {dest}",
      "Taladros y herramientas para obra en {dest}",
    ],
    items: [
      { description: "Taladros y herramientas", weight: [10, 18], dims: [55, 40, 30], base: 22 },
      { description: "Taladro percutor y juego de brocas", weight: [3, 6], dims: [40, 30, 12], base: 20 },
    ],
  },
  juguetes: {
    titles: [
      "Juguetes para tienda en {dest}",
      "Juguetes y artículos del hogar a {dest}",
    ],
    items: [
      { description: "Caja de juguetes surtidos", weight: [5, 9], dims: [50, 40, 30], base: 12 },
      { description: "Juguetes y rompecabezas para niños", weight: [3, 6], dims: [40, 30, 25], base: 10 },
    ],
  },
  salud: {
    titles: [
      "Medicinas refrigeradas a {dest}",
      "Suministros médicos para farmacia en {dest}",
    ],
    items: [
      { description: "Cava con medicinas refrigeradas", weight: [3, 6], dims: [40, 30, 30], base: 38 },
      { description: "Caja con medicinas y suministros médicos", weight: [2, 5], dims: [35, 28, 22], base: 26 },
    ],
  },
  varios: {
    titles: ["Mercancía variada a {dest}", "Encomienda general a {dest}"],
    items: [
      { description: "Caja de cartón con mercancía variada", weight: [3, 10], dims: [45, 35, 30], base: 10 },
    ],
  },
};

const CATEGORY_WEIGHTS: ReadonlyArray<readonly [Category, number]> = [
  ["motor", 12], ["documentos", 14], ["ropa", 14], ["electronica", 14],
  ["hogar", 10], ["oficina", 8], ["herramientas", 8], ["juguetes", 8],
  ["salud", 7], ["varios", 5],
];

const EVENT_NOTE: Record<package_status, string> = {
  RECEIVED: "Recibido en la agencia de origen",
  IN_TRANSIT: "En tránsito entre agencias",
  IN_WAREHOUSE: "En almacén de destino",
  OUT_FOR_DELIVERY: "En reparto de última milla",
  DELIVERED: "Entregado al destinatario",
  RETURNED: "Devuelto al remitente",
};

// ---------------------------------------------------------------- fechas

/** Instante `daysAgo` días antes del ancla, con hora laboral de Venezuela. */
function businessMoment(rng: Rng, anchor: Date, daysAgo: number): Date {
  const base = anchor.getTime() - daysAgo * DAY_MS;
  const d = new Date(base);
  // Hora local 8:00–19:00 (UTC-4) => 12:00–23:00 UTC.
  d.setUTCHours(rng.int(12, 22), rng.int(0, 59), rng.int(0, 59), 0);
  // Los domingos (hora local) se corren al sábado.
  if (new Date(d.getTime() - 4 * HOUR_MS).getUTCDay() === 0) {
    d.setTime(d.getTime() - DAY_MS);
  }
  return d;
}

function momentInPeriod(rng: Rng, anchor: Date, period: number): Date {
  const u = rng.next();
  const daysAgo = SPAN_DAYS - (period + u) * PERIOD_DAYS;
  const moment = businessMoment(rng, anchor, daysAgo);
  const latest = anchor.getTime() - rng.int(3, 30) * HOUR_MS;
  return new Date(Math.min(moment.getTime(), latest));
}

const round2 = (n: number) => Math.round(n * 100) / 100;

// ---------------------------------------------------------------- generador

export function buildDemoDataset(now: Date = new Date()): DemoDataset {
  const rng = makeRng(SEED);
  // Ancla: inicio de la hora actual (estabiliza reejecuciones en la misma hora).
  const anchor = new Date(Math.floor(now.getTime() / HOUR_MS) * HOUR_MS);
  const agencyNames = Object.keys(AGENCY_CITY);

  // ---- Contactos
  const fixtureContacts: DemoContact[] = userInformationSeedData.map((u) => ({
    email: u.userEmail,
    isFixture: true,
    first_name: u.first_name,
    last_name: u.last_name,
    document_id: u.document_id,
    phone: u.phone,
    address: u.address,
    birthday: u.birthday,
    created_at: new Date(anchor.getTime() - (SPAN_DAYS + 20) * DAY_MS),
    agencyName: u.agencyName,
    tags: [],
  }));

  const contactsPerPeriod = [3, 4, 5, 6, 8, 8];
  const namePairs = rng
    .shuffle(
      FIRST_NAMES.flatMap((f) => LAST_NAMES.map((l) => [f, l] as const)),
    )
    .slice(0, 40);
  const generated: DemoContact[] = [];
  const usedDocs = new Set<string>(
    userInformationSeedData.map((u) => u.document_id),
  );
  let nameIdx = 0;
  let bizIdx = 0;
  for (const [period, count] of contactsPerPeriod.entries()) {
    for (let i = 0; i < count; i++) {
      const n = generated.length + 1;
      const agencyName = rng.weighted([
        ["Caracas Central", 40],
        ["Valencia Centro", 33],
        ["Maracaibo Norte", 27],
      ] as const);
      const isBusiness = bizIdx < BUSINESSES.length && n % 8 === 0;
      let first: string;
      let last: string;
      let doc: string;
      if (isBusiness) {
        [first, last] = BUSINESSES[bizIdx++] as [string, string];
        doc = `J-${rng.int(30000000, 50999999)}-${rng.int(0, 9)}`;
      } else {
        [first, last] = namePairs[nameIdx++] as readonly [string, string] as [string, string];
        doc = `V-${rng.int(8000000, 30999999)}`;
      }
      while (usedDocs.has(doc)) doc = `V-${rng.int(8000000, 30999999)}`;
      usedDocs.add(doc);
      const createdAt = momentInPeriod(rng, anchor, period);
      const tags = ["bienvenida"];
      for (const tag of AGENCY_TAGS[agencyName] ?? []) {
        if (rng.chance(tag === "moroso" ? 0.1 : 0.3)) tags.push(tag);
      }
      generated.push({
        email: `cliente.${String(n).padStart(2, "0")}${DEMO_CONTACT_DOMAIN}`,
        isFixture: false,
        first_name: first,
        last_name: last,
        document_id: doc,
        phone: `+58 ${rng.pick([412, 414, 416, 424, 426])} ${rng.int(100, 999)} ${rng.int(1000, 9999)}`,
        address: `${rng.pick(AGENCY_STREETS[agencyName] as string[])}, ${AGENCY_CITY[agencyName]}`,
        birthday: new Date(
          Date.UTC(rng.int(1962, 2003), rng.int(0, 11), rng.int(1, 28)),
        ),
        created_at: createdAt,
        agencyName,
        tags,
      });
    }
  }
  const contacts = [...fixtureContacts, ...generated];

  // ---- Envíos (base): primer envío de cada contacto nuevo + recurrentes
  type Draft = {
    contact: DemoContact;
    received: Date;
    destination: string;
    category: Category;
    status: transfer_status;
  };
  const drafts: Draft[] = [];

  const pickDestination = (origin: string) => {
    const options: ReadonlyArray<readonly [string, number]> =
      origin === "Caracas Central"
        ? [["Valencia Centro", 55], ["Maracaibo Norte", 45]]
        : origin === "Valencia Centro"
          ? [["Caracas Central", 50], ["Maracaibo Norte", 50]]
          : [["Valencia Centro", 55], ["Caracas Central", 45]];
    return rng.weighted(options);
  };

  const pickStatus = (ageDays: number): transfer_status => {
    const S = transfer_status;
    if (ageDays > 35) {
      return rng.weighted([
        [S.COMPLETED, 86], [S.CANCELLED, 5], [S.REFUNDED, 5], [S.FAILED, 4],
      ] as const);
    }
    if (ageDays > 12) {
      return rng.weighted([
        [S.COMPLETED, 62], [S.READY_FOR_PICKUP, 10], [S.PROCESSING, 8],
        [S.CANCELLED, 6], [S.REFUNDED, 4], [S.FAILED, 3],
        [S.PENDING_PAYMENT, 4], [S.IN_REVIEW, 3],
      ] as const);
    }
    return rng.weighted([
      [S.PROCESSING, 28], [S.READY_FOR_PICKUP, 18], [S.PENDING_PAYMENT, 14],
      [S.CREATED, 12], [S.IN_REVIEW, 10], [S.COMPLETED, 12],
      [S.CANCELLED, 4], [S.FAILED, 2],
    ] as const);
  };

  const addDraft = (contact: DemoContact, received: Date) => {
    const ageDays = (anchor.getTime() - received.getTime()) / DAY_MS;
    drafts.push({
      contact,
      received,
      destination: pickDestination(contact.agencyName),
      category: rng.weighted(CATEGORY_WEIGHTS),
      status: pickStatus(ageDays),
    });
  };

  for (const contact of generated) {
    const first = new Date(
      contact.created_at.getTime() + rng.float(2, 72) * HOUR_MS,
    );
    const latest = anchor.getTime() - rng.int(2, 20) * HOUR_MS;
    addDraft(contact, new Date(Math.min(first.getTime(), latest)));
  }
  const extraPerPeriod = [4, 6, 8, 9, 10, 10];
  for (const [period, count] of extraPerPeriod.entries()) {
    for (let i = 0; i < count; i++) {
      const received = momentInPeriod(rng, anchor, period);
      const eligible = contacts.filter(
        (c) => c.created_at.getTime() <= received.getTime() - HOUR_MS,
      );
      addDraft(rng.pick(eligible), received);
    }
  }
  drafts.sort((a, b) => a.received.getTime() - b.received.getTime());

  // Garantiza que aparezcan los 9 estados (con la edad adecuada).
  const maxAge: Partial<Record<transfer_status, [number, number]>> = {
    CREATED: [0, 8], IN_REVIEW: [0, 20], PENDING_PAYMENT: [0, 30],
    PROCESSING: [0, 10], READY_FOR_PICKUP: [0, 14], CANCELLED: [5, 400],
    FAILED: [5, 400], REFUNDED: [5, 400],
  };
  for (const status of Object.values(transfer_status)) {
    if (drafts.some((d) => d.status === status)) continue;
    const [lo, hi] = maxAge[status] ?? [0, 400];
    const candidates = drafts.filter((d) => {
      const age = (anchor.getTime() - d.received.getTime()) / DAY_MS;
      return (
        age >= lo &&
        age <= hi &&
        drafts.filter((x) => x.status === d.status).length > 1
      );
    });
    if (candidates.length > 0) rng.pick(candidates).status = status;
  }

  // ---- Envíos completos con paquetes, eventos y pagos
  const orders: DemoOrder[] = [];
  const packages: DemoPackage[] = [];
  const events: DemoEvent[] = [];
  const payments: DemoPayment[] = [];
  const usedTracking = new Set<string>();
  const usedRefs = new Set<string>();
  let cashCounter = 0;

  const newTracking = (at: Date) => {
    let code: string;
    do {
      code = `DRL-${at.getUTCFullYear()}-${rng.hex(8).toUpperCase()}`;
    } while (usedTracking.has(code));
    usedTracking.add(code);
    return code;
  };
  const newReference = (method: payment_method) => {
    if (method === payment_method.CASH) {
      cashCounter += 1;
      return `EFE-${String(1000 + cashCounter)}`;
    }
    let ref: string;
    do {
      ref = String(rng.int(10000000, 99999999));
    } while (usedRefs.has(ref));
    usedRefs.add(ref);
    return ref;
  };

  const S = transfer_status;
  const inFlightStatuses = new Set<transfer_status>([
    S.PROCESSING, S.CREATED, S.PENDING_PAYMENT, S.IN_REVIEW,
  ]);
  const clampNow = (t: number) => Math.min(t, anchor.getTime() - 5 * MIN_MS);

  for (const draft of drafts) {
    const { contact, received: t0, status } = draft;
    const origin = contact.agencyName;
    const destination = draft.destination;
    const orderId = rng.uuid();
    const longRoute =
      new Set([origin, destination]).has("Caracas Central") &&
      new Set([origin, destination]).has("Maracaibo Norte");
    const hub = "Valencia Centro";
    const city = AGENCY_CITY[destination] as string;
    const cat = CATALOG[draft.category];
    const description = (rng.pick(cat.titles)).replace("{dest}", city);

    const pkgCount =
      draft.category === "documentos"
        ? 1
        : rng.weighted([[1, 60], [2, 28], [3, 12]] as const);

    // Estado de cada paquete según el del envío.
    const statusFor = (): package_status => {
      switch (status) {
        case S.COMPLETED: return package_status.DELIVERED;
        case S.READY_FOR_PICKUP: return package_status.IN_WAREHOUSE;
        case S.PROCESSING:
          return rng.weighted([
            [package_status.IN_TRANSIT, 60],
            [package_status.OUT_FOR_DELIVERY, 25],
            [package_status.RECEIVED, 15],
          ] as const);
        case S.CANCELLED:
        case S.FAILED:
        case S.REFUNDED: return package_status.RETURNED;
        default: return package_status.RECEIVED;
      }
    };

    let amount = 0;
    const orderPackages: Array<{ pkg: DemoPackage; warehouseAt: Date | null; deliveredAt: Date | null }> = [];

    for (let i = 0; i < pkgCount; i++) {
      const item = rng.pick(cat.items);
      const weight = round2(rng.float(item.weight[0], item.weight[1]));
      const scale = rng.float(0.9, 1.1);
      const dims = item.dims
        .map((d) => Math.max(1, Math.round(d * scale)))
        .join(" × ");
      amount += item.base + 4 + weight * 6.5 * (longRoute ? 1.35 : 1) + rng.float(0, 20);

      const pkgStatus = statusFor();
      const pkgId = rng.uuid();
      const createdAt = new Date(t0.getTime() + rng.int(0, 25) * MIN_MS);

      // Cadena de eventos con desfases acumulados (en horas).
      type Step = { status: package_status; agency: string; note: string; gapH: [number, number] };
      const steps: Step[] = [
        { status: package_status.RECEIVED, agency: origin, note: EVENT_NOTE.RECEIVED, gapH: [0, 0] },
      ];
      const pushTransit = (withHub: boolean) => {
        steps.push({
          status: package_status.IN_TRANSIT, agency: origin,
          note: "Despachado desde la agencia de origen", gapH: [4, 30],
        });
        if (withHub && longRoute) {
          steps.push({
            status: package_status.IN_TRANSIT, agency: hub,
            note: `En tránsito por ${hub}`, gapH: [8, 22],
          });
        }
      };
      if (pkgStatus === package_status.RETURNED) {
        if (status !== S.CANCELLED) pushTransit(false);
        steps.push({
          status: package_status.RETURNED, agency: origin,
          note: status === S.CANCELLED
            ? "Envío cancelado: devuelto al remitente"
            : EVENT_NOTE.RETURNED,
          gapH: [10, 40],
        });
      } else if (pkgStatus !== package_status.RECEIVED) {
        pushTransit(pkgStatus === package_status.IN_TRANSIT ? rng.chance(0.5) : true);
        if (pkgStatus !== package_status.IN_TRANSIT) {
          steps.push({ status: package_status.IN_WAREHOUSE, agency: destination, note: EVENT_NOTE.IN_WAREHOUSE, gapH: [10, 30] });
        }
        if (pkgStatus === package_status.OUT_FOR_DELIVERY || pkgStatus === package_status.DELIVERED) {
          steps.push({ status: package_status.OUT_FOR_DELIVERY, agency: destination, note: EVENT_NOTE.OUT_FOR_DELIVERY, gapH: [4, 20] });
        }
        if (pkgStatus === package_status.DELIVERED) {
          steps.push({ status: package_status.DELIVERED, agency: destination, note: EVENT_NOTE.DELIVERED, gapH: [1, 6] });
        }
      }

      // Tiempos: acumulados y comprimidos para no pasar del ancla.
      const gaps = steps.map((s) => rng.float(s.gapH[0], s.gapH[1]) * HOUR_MS);
      const totalGap = gaps.reduce((a, b) => a + b, 0);
      const room = Math.max(MIN_MS, anchor.getTime() - createdAt.getTime() - 10 * MIN_MS);
      const factor = totalGap > room ? room / totalGap : 1;
      let cursor = createdAt.getTime();
      let warehouseAt: Date | null = null;
      let deliveredAt: Date | null = null;
      for (const [k, step] of steps.entries()) {
        cursor += (gaps[k] as number) * factor;
        const at = new Date(k === 0 ? createdAt.getTime() : clampNow(cursor));
        events.push({
          packageId: pkgId, status: step.status, note: step.note,
          agencyName: step.agency, created_at: at,
        });
        if (step.status === package_status.IN_WAREHOUSE) warehouseAt = at;
        if (step.status === package_status.DELIVERED) deliveredAt = at;
      }
      // OUT_FOR_DELIVERY implica haber pasado por el almacén de destino.
      if (!warehouseAt && pkgStatus === package_status.OUT_FOR_DELIVERY) {
        warehouseAt = events.find(
          (e) => e.packageId === pkgId && e.status === package_status.OUT_FOR_DELIVERY,
        )?.created_at ?? null;
      }

      const pkg: DemoPackage = {
        id: pkgId,
        orderId,
        contactEmail: contact.email,
        tracking_code: newTracking(createdAt),
        description: item.description,
        weight_kg: weight,
        dimensions: `${dims} cm`,
        status: pkgStatus,
        created_at: createdAt,
      };
      packages.push(pkg);
      orderPackages.push({ pkg, warehouseAt, deliveredAt });
    }

    amount = round2(Math.min(600, Math.max(10, amount)));

    // Llegada: solo si todos los paquetes pasaron por el almacén de destino;
    // si no, es la fecha estimada (columna obligatoria en el esquema).
    const allArrived = orderPackages.every((p) => p.warehouseAt !== null);
    let arrived: Date;
    if (allArrived && status !== S.CANCELLED && status !== S.FAILED && status !== S.REFUNDED) {
      arrived = new Date(
        Math.max(...orderPackages.map((p) => (p.warehouseAt as Date).getTime())),
      );
    } else {
      arrived = new Date(t0.getTime() + rng.float(2, 4) * DAY_MS);
      if (inFlightStatuses.has(status) && arrived.getTime() <= anchor.getTime()) {
        arrived = new Date(anchor.getTime() + rng.float(6, 36) * HOUR_MS);
      }
    }
    if (arrived.getTime() <= t0.getTime()) {
      arrived = new Date(t0.getTime() + 6 * HOUR_MS);
    }

    orders.push({
      id: orderId,
      contactEmail: contact.email,
      originAgencyName: origin,
      destinationAgencyName: destination,
      date_received: t0,
      date_arrived: arrived,
      description,
      amount,
      status,
    });

    // ---- Pagos del envío
    if (status === S.CREATED) continue;
    if (status === S.CANCELLED && !rng.chance(0.4)) continue;

    const ageDays = (anchor.getTime() - t0.getTime()) / DAY_MS;
    const single = orderPackages.length === 1 ? orderPackages[0] : undefined;
    const delivered = orderPackages[0]?.deliveredAt ?? null;
    const collect = status === S.COMPLETED && delivered !== null && rng.chance(0.35);
    const kind = collect ? payment_kind.COLLECT : payment_kind.PREPAID;
    const method = rng.weighted([
      [payment_method.TRANSFER, 40], [payment_method.MOBILE_PAYMENT, 40], [payment_method.CASH, 20],
    ] as const);
    const bank = method === payment_method.CASH ? "Efectivo (caja)" : rng.pick(BANKS);

    let payStatus: payment_status;
    switch (status) {
      case S.PENDING_PAYMENT:
        payStatus = rng.chance(0.7) ? payment_status.PENDING : payment_status.REJECTED;
        break;
      case S.IN_REVIEW: payStatus = payment_status.PENDING; break;
      case S.FAILED:
      case S.CANCELLED: payStatus = payment_status.REJECTED; break;
      default:
        payStatus =
          status !== S.COMPLETED && rng.chance(0.04) && ageDays < 3
            ? payment_status.PENDING
            : payment_status.APPROVED;
    }

    const makePayment = (
      paidAt: Date,
      st: payment_status,
      noteOverride?: string,
      share?: { packageId: string; amount: number },
    ) => {
      const paid = new Date(clampNow(paidAt.getTime()));
      const validated =
        st === payment_status.PENDING
          ? null
          : new Date(clampNow(paid.getTime() + rng.int(5, 180) * MIN_MS));
      payments.push({
        contactEmail: contact.email,
        orderId,
        packageId: share?.packageId ?? single?.pkg.id ?? null,
        reference: newReference(method),
        bank,
        amount: share?.amount ?? amount,
        status: st,
        method,
        kind,
        paid_at: paid,
        validated_at: validated,
        note:
          noteOverride ??
          (st === payment_status.APPROVED
            ? "Validado con el banco (simulado)."
            : st === payment_status.REJECTED
              ? "El banco no encontró la referencia (simulado)."
              : ""),
      });
      return paid;
    };

    if (collect && delivered) {
      // Cobro destino: un pago por paquete entregado; la suma iguala el monto.
      let remaining = amount;
      for (const [k, op] of orderPackages.entries()) {
        const part =
          k === orderPackages.length - 1
            ? remaining
            : round2(amount / orderPackages.length);
        remaining = round2(remaining - part);
        makePayment(
          new Date(
            (op.deliveredAt ?? delivered).getTime() + rng.int(0, 30) * MIN_MS,
          ),
          payStatus,
          undefined,
          { packageId: op.pkg.id, amount: part },
        );
      }
    } else {
      const firstTry = new Date(t0.getTime() + rng.int(5, 480) * MIN_MS);
      const retry =
        method !== payment_method.CASH &&
        payStatus === payment_status.APPROVED &&
        rng.chance(0.08);
      if (retry) {
        const rejected = makePayment(
          new Date(t0.getTime() + rng.int(5, 60) * MIN_MS),
          payment_status.REJECTED,
          "Referencia no coincide; el cliente volvió a reportar el pago.",
        );
        makePayment(new Date(rejected.getTime() + rng.int(60, 360) * MIN_MS), payStatus);
      } else {
        makePayment(firstTry, payStatus);
      }
    }
  }

  return { anchor, contacts, orders, packages, events, payments };
}

let cached: DemoDataset | null = null;

/** Dataset compartido por todos los seeders de una misma ejecución. */
export function getDemoDataset(): DemoDataset {
  cached ??= buildDemoDataset();
  return cached;
}
