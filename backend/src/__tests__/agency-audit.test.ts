import request from "supertest";
import jwt from "jsonwebtoken";
import { beforeEach, describe, expect, it, vi } from "vitest";

process.env.JWT_SECRET = "test-secret";

const mocks = vi.hoisted(() => ({
  recordAudit: vi.fn(),
  scope: { all: true, ids: [] as string[] },
}));

vi.mock("../database/prisma", () => ({ prisma: {} }));
vi.mock("../features/Audit/audit.helper.js", () => ({ recordAudit: mocks.recordAudit }));
vi.mock("../features/Auth/agencyScope.js", async (orig) => ({
  ...(await orig<object>()),
  resolveWriteScope: async () => mocks.scope,
  resolveAgencyScope: async () => mocks.scope,
}));

const { app } = await import("../app.js");
const { AgencyService } = await import("../features/Agencies/agency.service.js");
const { OrderService } = await import("../features/Orders/order.service.js");

const token = jwt.sign({ sub: "u1", email: "a@b.c", role: "ADMIN" }, "test-secret");
const auth = { Authorization: `Bearer ${token}` };
const agency = { id: "ag1", name: "Sede", location: "Caracas" };
const order = {
  id: "o1",
  origin_agency_id: "a1",
  destination_agency_id: "b1",
  status: "CREATED",
};
const S = AgencyService.prototype as any;
const O = OrderService.prototype as any;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.scope = { all: true, ids: [] };
  S.createAgency = vi.fn().mockResolvedValue(agency);
  S.updateAgency = vi.fn().mockResolvedValue(agency);
  S.updateAgencyTheme = vi.fn().mockResolvedValue(agency);
  S.updateAgencyDashboard = vi.fn().mockResolvedValue(agency);
  S.deleteAgency = vi.fn().mockResolvedValue(undefined);
  O.getOrderById = vi.fn().mockResolvedValue(order);
  O.createOrder = vi.fn().mockResolvedValue(order);
  O.updateOrder = vi.fn().mockResolvedValue(order);
  O.deleteOrder = vi.fn().mockResolvedValue(undefined);
});

const audited = (action: string, entity: string, agency_id: string) =>
  expect(mocks.recordAudit).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ action, entity, agency_id, detail: expect.any(String) }),
  );

describe("auditoría de agencias", () => {
  it("create", async () => {
    const res = await request(app).post("/agencies").set(auth).send({ name: "Sede", location: "Caracas", user_id: "11111111-1111-4111-8111-111111111111" });
    expect(res.status).toBe(201);
    audited("agency.create", "agency", "ag1");
  });
  it("update", async () => {
    await request(app).put("/agencies/ag1").set(auth).send({ name: "X" });
    audited("agency.update", "agency", "ag1");
  });
  it("theme", async () => {
    await request(app).put("/agencies/ag1/theme").set(auth).send({ theme: null });
    audited("agency.update", "agency", "ag1");
  });
  it("dashboard", async () => {
    await request(app).put("/agencies/ag1/dashboard").set(auth).send({ layout: null });
    audited("agency.update", "agency", "ag1");
  });
  it("delete", async () => {
    const res = await request(app).delete("/agencies/ag1").set(auth);
    expect(res.status).toBe(204);
    audited("agency.delete", "agency", "ag1");
  });
});

describe("auditoría de órdenes", () => {
  const body = {
    user_id: "11111111-1111-4111-8111-111111111111",
    date_arrived: new Date(Date.now() + 86400000).toISOString(),
    date_received: new Date().toISOString(),
    origin_agency_id: "11111111-1111-4111-8111-111111111111",
    destination_agency_id: "22222222-2222-4222-8222-222222222222",
    description: "d",
    amount: 1,
    packages: [{ description: "p", weight_kg: 1, contact_id: "11111111-1111-4111-8111-111111111111" }],
  };
  it("create", async () => {
    const res = await request(app).post("/orders").set(auth).send(body);
    expect(res.status).toBe(201);
    audited("order.create", "order", "11111111-1111-4111-8111-111111111111");
  });
  it("update", async () => {
    await request(app).put("/orders/o1").set(auth).send({ status: "PROCESSING" });
    audited("order.update", "order", "a1");
  });
  it("delete", async () => {
    await request(app).delete("/orders/o1").set(auth);
    audited("order.delete", "order", "a1");
  });
});

describe("GET /orders/:id alcance", () => {
  it("fuera de alcance da 404", async () => {
    mocks.scope = { all: false, ids: ["zzz"] };
    const res = await request(app).get("/orders/o1").set(auth);
    expect(res.status).toBe(404);
  });
  it("dentro de alcance da 200", async () => {
    mocks.scope = { all: false, ids: ["b1"] };
    const res = await request(app).get("/orders/o1").set(auth);
    expect(res.status).toBe(200);
  });
});
