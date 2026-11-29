import request from "supertest";
import jwt from "jsonwebtoken";
import { beforeEach, describe, expect, it, vi } from "vitest";

process.env.JWT_SECRET = "test-secret";

const m = vi.hoisted(() => {
  const tx = {
    packages: { findUnique: vi.fn(), update: vi.fn() },
    package_events: { create: vi.fn(), deleteMany: vi.fn(), findFirst: vi.fn() },
    pipeline_stages: { findFirst: vi.fn(), findUnique: vi.fn() },
    transactions: { findMany: vi.fn() },
    orders: { findUnique: vi.fn() },
  };
  return {
    tx,
    agencyDelete: vi.fn(),
    agencyCreate: vi.fn(),
    agencyUpdate: vi.fn(),
    firePackageDelivered: vi.fn(),
    fireStageChanged: vi.fn(),
  };
});

vi.mock("../database/prisma", () => ({
  prisma: {
    $transaction: async (fn: (t: typeof m.tx) => unknown) => fn(m.tx),
    packages: { findUnique: m.tx.packages.findUnique },
    agencies: { delete: m.agencyDelete, create: m.agencyCreate, update: m.agencyUpdate },
  },
}));
vi.mock("../features/Auth/agencyScope.js", async (orig) => ({
  ...(await orig<object>()),
  resolveWriteScope: async () => ({ all: true, ids: [] }),
  resolveAgencyScope: async () => ({ all: true, ids: [] }),
}));
vi.mock("../features/Audit/audit.helper.js", () => ({ recordAudit: vi.fn() }));
vi.mock("../features/Notifications/notification.helper.js", () => ({ notify: vi.fn() }));
vi.mock("../features/Automations/engine/index.js", async (orig) => ({
  ...(await orig<object>()),
  firePackageDelivered: m.firePackageDelivered,
  fireStageChanged: m.fireStageChanged,
  safeFire: (p: unknown) => p,
}));

const { app } = await import("../app.js");
const { Prisma } = await import("../generated/prisma/client.js");
const { PackageService } = await import("../features/Packages/package.service.js");

const G = "11111111-1111-4111-8111-111111111111";
const sign = (role: string) =>
  ({ Authorization: `Bearer ${jwt.sign({ sub: "u1", email: "a@b.c", role }, "test-secret")}` });
const admin = sign("ADMIN");
const superadmin = sign("SUPERADMIN");
const PENDING_MSG = "Cobro a destino pendiente: registra el pago antes de entregar.";

const pkg = { id: "p1", status: "IN_TRANSIT", stage_id: "s0", tracking_code: "DRL-1" };
const updateBody = { description: "abc", weight_kg: 1, contact_id: G };

beforeEach(() => {
  vi.clearAllMocks();
  (PackageService.prototype as any).getPackageAgencyId = vi.fn().mockResolvedValue("ag");
  (PackageService.prototype as any).getContactAgencyId = vi.fn().mockResolvedValue("ag");
  m.tx.packages.findUnique.mockResolvedValue({ ...pkg });
  m.tx.packages.update.mockImplementation(async ({ data }) => ({ ...pkg, ...data }));
  m.tx.pipeline_stages.findFirst.mockResolvedValue({ id: "sys-stage" });
  m.tx.transactions.findMany.mockResolvedValue([]);
  m.tx.package_events.deleteMany.mockResolvedValue({ count: 1 });
  m.tx.package_events.findFirst.mockResolvedValue(null);
});

describe("#6 package_delivered solo al cambiar a DELIVERED", () => {
  it("editar un paquete ya entregado no dispara", async () => {
    m.tx.packages.findUnique.mockResolvedValue({ ...pkg, status: "DELIVERED" });
    const res = await request(app).put("/packages/p1").set(admin).send({ ...updateBody, status: "DELIVERED" });
    expect(res.status).toBe(200);
    expect(m.firePackageDelivered).not.toHaveBeenCalled();
  });
  it("editar a DELIVERED desde otro estado dispara una vez", async () => {
    await request(app).put("/packages/p1").set(admin).send({ ...updateBody, status: "DELIVERED" });
    expect(m.firePackageDelivered).toHaveBeenCalledTimes(1);
  });
  it("mover a la misma etapa no dispara stage_changed ni delivered", async () => {
    m.tx.pipeline_stages.findUnique.mockResolvedValue({ id: G, name: "Entregado", status: "DELIVERED" });
    m.tx.packages.findUnique.mockResolvedValue({ status: "DELIVERED", stage_id: G });
    const res = await request(app).put("/packages/p1/stage").set(admin).send({ stage_id: G });
    expect(res.status).toBe(200);
    expect(m.fireStageChanged).not.toHaveBeenCalled();
    expect(m.firePackageDelivered).not.toHaveBeenCalled();
  });
});

describe("#7 historial inmutable", () => {
  it("DELETE evento: ADMIN recibe 403", async () => {
    const res = await request(app).delete("/packages/p1/events/e1").set(admin);
    expect(res.status).toBe(403);
    expect(m.tx.package_events.deleteMany).not.toHaveBeenCalled();
  });
  it("SUPERADMIN: acota por paquete y recalcula estado/etapa", async () => {
    m.tx.package_events.findFirst.mockResolvedValue({ status: "RECEIVED" });
    const res = await request(app).delete("/packages/p1/events/e1").set(superadmin);
    expect(res.status).toBe(200);
    expect(m.tx.package_events.deleteMany).toHaveBeenCalledWith({ where: { id: "e1", package_id: "p1" } });
    expect(m.tx.packages.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: "RECEIVED" } }),
    );
    expect(m.tx.packages.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { stage_id: "sys-stage" } }),
    );
  });
  it("evento de otro paquete da 404", async () => {
    m.tx.package_events.deleteMany.mockResolvedValue({ count: 0 });
    const res = await request(app).delete("/packages/p1/events/e9").set(superadmin);
    expect(res.status).toBe(404);
  });
});

describe("#13 checkpoint sincroniza etapa; editar sin order_id no lo borra", () => {
  it("checkpoint actualiza stage_id", async () => {
    const res = await request(app).post("/packages/p1/events").set(admin).send({ status: "RECEIVED", note: "Corrección: x" });
    expect(res.status).toBe(201);
    expect(m.tx.packages.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { stage_id: "sys-stage" } }),
    );
    expect(m.tx.package_events.create.mock.calls[0]![0].data.note).toBe("Corrección: x");
  });
  it("PUT sin order_id no incluye order_id", async () => {
    await request(app).put("/packages/p1").set(admin).send(updateBody);
    expect(m.tx.packages.update.mock.calls[0]![0].data).not.toHaveProperty("order_id");
  });
  it("PUT con order_id lo cambia", async () => {
    await request(app).put("/packages/p1").set(admin).send({ ...updateBody, order_id: G });
    expect(m.tx.packages.update.mock.calls[0]![0].data.order_id).toBe(G);
  });
});

describe("#14 cobro a destino pendiente bloquea la entrega", () => {
  const collect = (status: string, method = "TRANSFER") => [{ status, method }];
  it("edición: 409", async () => {
    m.tx.transactions.findMany.mockResolvedValue(collect("PENDING"));
    const res = await request(app).put("/packages/p1").set(admin).send({ ...updateBody, status: "DELIVERED" });
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(PENDING_MSG);
    expect(m.firePackageDelivered).not.toHaveBeenCalled();
  });
  it("checkpoint: 409", async () => {
    m.tx.transactions.findMany.mockResolvedValue(collect("PENDING"));
    const res = await request(app).post("/packages/p1/events").set(admin).send({ status: "DELIVERED" });
    expect(res.status).toBe(409);
    expect(m.tx.package_events.create).not.toHaveBeenCalled();
  });
  it("mover a etapa de entrega: 409", async () => {
    m.tx.pipeline_stages.findUnique.mockResolvedValue({ id: G, name: "Entregado", status: "DELIVERED" });
    m.tx.transactions.findMany.mockResolvedValue(collect("REJECTED"));
    const res = await request(app).put("/packages/p1/stage").set(admin).send({ stage_id: G });
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(PENDING_MSG);
  });
  it("pago APROBADO permite entregar", async () => {
    m.tx.transactions.findMany.mockResolvedValue(collect("APPROVED"));
    const res = await request(app).post("/packages/p1/events").set(admin).send({ status: "DELIVERED" });
    expect(res.status).toBe(201);
  });
  it("pago en EFECTIVO permite entregar", async () => {
    m.tx.transactions.findMany.mockResolvedValue(collect("PENDING", "CASH"));
    const res = await request(app).post("/packages/p1/events").set(admin).send({ status: "DELIVERED" });
    expect(res.status).toBe(201);
  });
  it("sin cobro a destino permite entregar", async () => {
    const res = await request(app).post("/packages/p1/events").set(admin).send({ status: "DELIVERED" });
    expect(res.status).toBe(201);
  });
});

describe("#8/#9 agencias", () => {
  it("DELETE con FK da 409 con mensaje", async () => {
    m.agencyDelete.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("fk", { code: "P2003", clientVersion: "x" }),
    );
    const res = await request(app).delete("/agencies/a1").set(admin);
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(
      "La agencia tiene envíos o contactos asociados; desactívala en lugar de eliminarla.",
    );
  });
  it("DELETE con error desconocido da 500", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    m.agencyDelete.mockRejectedValue(new Error("boom"));
    const res = await request(app).delete("/agencies/a1").set(admin);
    expect(res.status).toBe(500);
  });
  it("DELETE inexistente da 404", async () => {
    m.agencyDelete.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("nf", { code: "P2025", clientVersion: "x" }),
    );
    const res = await request(app).delete("/agencies/a1").set(admin);
    expect(res.status).toBe(404);
  });
  it("crear con is_active=false lo respeta", async () => {
    m.agencyCreate.mockImplementation(async ({ data }) => ({ id: "n", ...data }));
    const res = await request(app).post("/agencies").set(admin).send({ name: "S", location: "L", user_id: G, is_active: false });
    expect(res.status).toBe(201);
    expect(m.agencyCreate.mock.calls[0]![0].data.is_active).toBe(false);
  });
  it("actualizar sin is_active no reactiva", async () => {
    m.agencyUpdate.mockImplementation(async ({ data }) => ({ id: "a1", ...data }));
    await request(app).put("/agencies/a1").set(admin).send({ name: "S", location: "L" });
    expect(m.agencyUpdate.mock.calls[0]![0].data).not.toHaveProperty("is_active");
  });
});
