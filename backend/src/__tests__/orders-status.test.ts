import request from "supertest";
import jwt from "jsonwebtoken";
import { beforeEach, describe, expect, it, vi } from "vitest";

process.env.JWT_SECRET = "test-secret";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  update: vi.fn(),
  fireOrderCompleted: vi.fn(),
  pkgFindMany: vi.fn(),
  txFindMany: vi.fn(),
}));

vi.mock("../database/prisma", () => ({
  prisma: {
    orders: { findUnique: mocks.findUnique, update: mocks.update },
    packages: { findMany: mocks.pkgFindMany },
    transactions: { findMany: mocks.txFindMany },
  },
}));
vi.mock("../features/Auth/agencyScope.js", async (orig) => ({
  ...(await orig<object>()),
  resolveWriteScope: async () => ({ all: true, ids: [] }),
  resolveAgencyScope: async () => ({ all: true, ids: [] }),
}));
vi.mock("../features/Automations/engine/index.js", async (orig) => ({
  ...(await orig<object>()),
  fireOrderCompleted: mocks.fireOrderCompleted,
  safeFire: (p: unknown) => p,
}));

const { app } = await import("../app.js");
const { Prisma } = await import("../generated/prisma/client.js");

const token = jwt.sign({ sub: "u1", email: "a@b.c", role: "ADMIN" }, "test-secret");
const auth = { Authorization: `Bearer ${token}` };
const existing = {
  id: "o1",
  user_id: "u",
  date_arrived: new Date(),
  date_received: new Date(),
  origin_agency_id: "a",
  destination_agency_id: "b",
  description: "d",
  amount: 1,
  status: "CREATED",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.findUnique.mockResolvedValue(existing);
  mocks.pkgFindMany.mockResolvedValue([]);
  mocks.txFindMany.mockResolvedValue([]);
  mocks.update.mockImplementation(async ({ data }) => ({ ...existing, ...data }));
});

describe("PUT /orders/:id status", () => {
  it("persiste status y lo devuelve", async () => {
    const res = await request(app).put("/orders/o1").set(auth).send({ status: "PROCESSING" });
    expect(res.status).toBe(200);
    expect(mocks.update.mock.calls[0]![0].data.status).toBe("PROCESSING");
    expect(res.body.status).toBe("PROCESSING");
    expect(mocks.fireOrderCompleted).not.toHaveBeenCalled();
  });

  it("dispara order_completed solo al cambiar a COMPLETED", async () => {
    mocks.findUnique.mockResolvedValue({ ...existing, status: "PROCESSING" });
    mocks.pkgFindMany.mockResolvedValue([{ id: "p1", status: "DELIVERED" }]);
    mocks.txFindMany.mockResolvedValue([
      { id: "t1", amount: 1, status: "APPROVED", method: "TRANSFER", kind: "PREPAID", package_id: null },
    ]);
    const ok = await request(app).put("/orders/o1").set(auth).send({ status: "COMPLETED" });
    expect(ok.status).toBe(200);
    expect(mocks.fireOrderCompleted).toHaveBeenCalledTimes(1);
    mocks.fireOrderCompleted.mockClear();
    mocks.findUnique.mockResolvedValue({ ...existing, status: "COMPLETED" });
    await request(app).put("/orders/o1").set(auth).send({ status: "COMPLETED" });
    expect(mocks.fireOrderCompleted).not.toHaveBeenCalled();
  });

  it("estado inválido da 400", async () => {
    const res = await request(app).put("/orders/o1").set(auth).send({ status: "NOPE" });
    expect(res.status).toBe(400);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("orden inexistente da 404", async () => {
    mocks.findUnique.mockResolvedValue(null);
    const res = await request(app).put("/orders/zzz").set(auth).send({ status: "PROCESSING" });
    expect(res.status).toBe(404);
  });

  it("P2025 en update da 404", async () => {
    mocks.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("x", { code: "P2025", clientVersion: "t" }),
    );
    const res = await request(app).put("/orders/o1").set(auth).send({ status: "PROCESSING" });
    expect(res.status).toBe(404);
  });

  it("otros errores dan 500", async () => {
    mocks.update.mockRejectedValue(new Error("boom"));
    const res = await request(app).put("/orders/o1").set(auth).send({ status: "PROCESSING" });
    expect(res.status).toBe(500);
  });
});

const put = (status: string, from: string) => {
  mocks.findUnique.mockResolvedValue({ ...existing, status: from });
  return request(app).put("/orders/o1").set(auth).send({ status });
};

describe("transiciones de estado", () => {
  const allowed: [string, string][] = [
    ["CREATED", "PENDING_PAYMENT"],
    ["CREATED", "PROCESSING"],
    ["CREATED", "CANCELLED"],
    ["PENDING_PAYMENT", "PROCESSING"],
    ["PENDING_PAYMENT", "CANCELLED"],
    ["IN_REVIEW", "PROCESSING"],
    ["PROCESSING", "READY_FOR_PICKUP"],
    ["PROCESSING", "FAILED"],
    ["READY_FOR_PICKUP", "FAILED"],
    ["FAILED", "PROCESSING"],
    ["FAILED", "REFUNDED"],
    ["COMPLETED", "REFUNDED"],
  ];
  it.each(allowed)("%s -> %s es válida", async (from, to) => {
    expect((await put(to, from)).status).toBe(200);
  });

  const denied: [string, string][] = [
    ["CREATED", "COMPLETED"],
    ["PENDING_PAYMENT", "CREATED"],
    ["PROCESSING", "CREATED"],
    ["COMPLETED", "PROCESSING"],
    ["CANCELLED", "PROCESSING"],
    ["REFUNDED", "CREATED"],
    ["READY_FOR_PICKUP", "CANCELLED"],
  ];
  it.each(denied)("%s -> %s da 409 con ambos estados", async (from, to) => {
    const res = await put(to, from);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/Registrado|Pago pendiente|En ruta|Entregado|Cancelado|Reembolsado|Disponible/);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("mismo estado es no-op válido", async () => {
    expect((await put("COMPLETED", "COMPLETED")).status).toBe(200);
  });
});

describe("COMPLETED exige entrega y pago", () => {
  const paidTx = { id: "t1", amount: 10, status: "APPROVED", method: "TRANSFER", kind: "PREPAID", package_id: null };
  beforeEach(() => {
    mocks.findUnique.mockResolvedValue({ ...existing, status: "PROCESSING", amount: 10 });
  });
  const complete = () => request(app).put("/orders/o1").set(auth).send({ status: "COMPLETED" });

  it("409 si falta un paquete por entregar", async () => {
    mocks.pkgFindMany.mockResolvedValue([
      { id: "p1", status: "DELIVERED" },
      { id: "p2", status: "IN_TRANSIT" },
    ]);
    mocks.txFindMany.mockResolvedValue([paidTx]);
    const res = await complete();
    expect(res.status).toBe(409);
    expect(res.body.message).toContain("Faltan paquetes por entregar");
  });

  it("409 si el envío no está pagado", async () => {
    mocks.pkgFindMany.mockResolvedValue([{ id: "p1", status: "DELIVERED" }]);
    mocks.txFindMany.mockResolvedValue([{ ...paidTx, status: "PENDING" }]);
    const res = await complete();
    expect(res.status).toBe(409);
    expect(res.body.message).toContain("El envío no está pagado");
  });

  it("pagos aprobados que suman el monto permiten completar", async () => {
    mocks.pkgFindMany.mockResolvedValue([{ id: "p1", status: "DELIVERED" }]);
    mocks.txFindMany.mockResolvedValue([
      { ...paidTx, id: "a", amount: 4 },
      { ...paidTx, id: "b", amount: 6 },
    ]);
    expect((await complete()).status).toBe(200);
  });

  it("cobro destino: cada paquete con pago COLLECT aprobado o en efectivo", async () => {
    mocks.pkgFindMany.mockResolvedValue([
      { id: "p1", status: "DELIVERED" },
      { id: "p2", status: "DELIVERED" },
    ]);
    mocks.txFindMany.mockResolvedValue([
      { id: "a", amount: 1, status: "APPROVED", method: "TRANSFER", kind: "COLLECT", package_id: "p1" },
      { id: "b", amount: 1, status: "PENDING", method: "CASH", kind: "COLLECT", package_id: "p2" },
    ]);
    expect((await complete()).status).toBe(200);
  });

  it("cobro destino incompleto da 409", async () => {
    mocks.pkgFindMany.mockResolvedValue([
      { id: "p1", status: "DELIVERED" },
      { id: "p2", status: "DELIVERED" },
    ]);
    mocks.txFindMany.mockResolvedValue([
      { id: "a", amount: 1, status: "APPROVED", method: "TRANSFER", kind: "COLLECT", package_id: "p1" },
    ]);
    expect((await complete()).status).toBe(409);
  });
});

describe("validación de origen/destino y fechas", () => {
  const A = "11111111-1111-4111-8111-111111111111";
  const B = "22222222-2222-4222-8222-222222222222";
  const base = {
    user_id: A,
    date_received: "2026-01-02",
    date_arrived: "2026-01-05",
    origin_agency_id: A,
    destination_agency_id: B,
    description: "d",
    amount: 1,
    packages: [{ description: "p", weight_kg: 1, contact_id: A }],
  };
  it("crear con origen = destino da 400", async () => {
    const res = await request(app).post("/orders").set(auth).send({ ...base, destination_agency_id: A });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain("origen y el destino");
  });
  it("crear con llegada anterior a recepción da 400", async () => {
    const res = await request(app).post("/orders").set(auth).send({ ...base, date_arrived: "2026-01-01" });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain("fecha de llegada");
  });
  it("actualizar compara con valores existentes (fechas)", async () => {
    mocks.findUnique.mockResolvedValue({ ...existing, date_received: new Date("2026-03-01") });
    const res = await request(app).put("/orders/o1").set(auth).send({ date_arrived: "2026-02-01" });
    expect(res.status).toBe(400);
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("actualizar compara con valores existentes (agencias)", async () => {
    mocks.findUnique.mockResolvedValue({ ...existing, origin_agency_id: A });
    const res = await request(app).put("/orders/o1").set(auth).send({ destination_agency_id: A });
    expect(res.status).toBe(400);
  });
});
