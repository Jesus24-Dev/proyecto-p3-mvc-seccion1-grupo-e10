import request from "supertest";
import jwt from "jsonwebtoken";
import { beforeEach, describe, expect, it, vi } from "vitest";

process.env.JWT_SECRET = "test-secret";

const mocks = vi.hoisted(() => ({
  txFindUnique: vi.fn(),
  txCreate: vi.fn(),
  txUpdate: vi.fn(),
  txAggregate: vi.fn(),
  orderFindUnique: vi.fn(),
  contactFindUnique: vi.fn(),
}));

vi.mock("../database/prisma", () => ({
  prisma: {
    transactions: {
      findUnique: mocks.txFindUnique,
      create: mocks.txCreate,
      update: mocks.txUpdate,
      aggregate: mocks.txAggregate,
    },
    orders: { findUnique: mocks.orderFindUnique },
    users_information: { findUnique: mocks.contactFindUnique },
  },
}));
vi.mock("../features/Audit/audit.helper.js", () => ({ recordAudit: vi.fn() }));
vi.mock("../features/Notifications/notification.helper.js", () => ({ notify: vi.fn() }));
vi.mock("../features/Auth/agencyScope.js", async (orig) => ({
  ...(await orig<object>()),
  resolveWriteScope: async () => ({ all: true, ids: [] }),
  resolveAgencyScope: async () => ({ all: true, ids: [] }),
}));

const { app } = await import("../app.js");

const token = jwt.sign({ sub: "u1", email: "a@b.c", role: "ADMIN" }, "test-secret");
const auth = { Authorization: `Bearer ${token}` };
const CONTACT = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

const payment = (status: string) => ({
  id: "p1",
  reference: "123456789",
  method: "TRANSFER",
  amount: 10,
  status,
});
const body = (extra: object = {}) => ({
  reference: "123456789",
  amount: 40,
  paid_at: "2026-01-01",
  contact_id: CONTACT,
  order_id: "o1",
  ...extra,
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.contactFindUnique.mockResolvedValue({ agency_id: "a1", deleted_at: null });
  mocks.orderFindUnique.mockResolvedValue({
    id: "o1",
    amount: 100,
    packages: [{ contact_id: CONTACT }],
  });
  mocks.txAggregate.mockResolvedValue({ _sum: { amount: 60 } });
  mocks.txCreate.mockImplementation(async ({ data }) => ({ id: "p9", ...data }));
  mocks.txUpdate.mockImplementation(async ({ data }) => ({ id: "p1", ...data }));
});

describe("regla #10: solo un pago PENDING cambia de estado", () => {
  it.each(["APPROVED", "REJECTED"])("rechazar un pago %s da 409", async (status) => {
    mocks.txFindUnique.mockResolvedValue(payment(status));
    const res = await request(app).post("/payments/p1/reject").set(auth);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/ya fue (aprobado|rechazado)/);
    expect(mocks.txUpdate).not.toHaveBeenCalled();
  });

  it("validar un pago APPROVED da 409 y no cambia datos", async () => {
    mocks.txFindUnique.mockResolvedValue(payment("APPROVED"));
    const res = await request(app).post("/payments/p1/validate").set(auth);
    expect(res.status).toBe(409);
    expect(res.body.message).toBe("El pago ya fue aprobado.");
    expect(mocks.txUpdate).not.toHaveBeenCalled();
  });

  it("rechazar un pago PENDING funciona", async () => {
    mocks.txFindUnique.mockResolvedValue(payment("PENDING"));
    const res = await request(app).post("/payments/p1/reject").set(auth);
    expect(res.status).toBe(200);
    expect(mocks.txUpdate.mock.calls[0]![0].data.status).toBe("REJECTED");
  });
});

describe("regla #11: pago contra envío", () => {
  it("crea un pago que cabe en el saldo (100 - 60 = 40)", async () => {
    const res = await request(app).post("/payments").set(auth).send(body());
    expect(res.status).toBe(201);
  });

  it("supera el saldo pendiente da 400", async () => {
    const res = await request(app).post("/payments").set(auth).send(body({ amount: 40.5 }));
    expect(res.status).toBe(400);
    expect(res.body.message).toBe("El monto supera el saldo pendiente (USD 40,00).");
    expect(mocks.txCreate).not.toHaveBeenCalled();
  });

  it("el envío de otro contacto da 400", async () => {
    mocks.orderFindUnique.mockResolvedValue({
      id: "o1",
      amount: 100,
      packages: [{ contact_id: OTHER }],
    });
    const res = await request(app).post("/payments").set(auth).send(body());
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/no pertenece al cliente/);
    expect(mocks.txCreate).not.toHaveBeenCalled();
  });

  it("envío inexistente da 400", async () => {
    mocks.orderFindUnique.mockResolvedValue(null);
    const res = await request(app).post("/payments").set(auth).send(body());
    expect(res.status).toBe(400);
  });

  it("contacto en la papelera da 400", async () => {
    mocks.contactFindUnique.mockResolvedValue({ agency_id: "a1", deleted_at: new Date() });
    const res = await request(app).post("/payments").set(auth).send(body({ order_id: undefined }));
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/papelera/);
    expect(mocks.txCreate).not.toHaveBeenCalled();
  });

  it("sin envío no se valida el saldo", async () => {
    const res = await request(app)
      .post("/payments")
      .set(auth)
      .send(body({ order_id: undefined, amount: 9999 }));
    expect(res.status).toBe(201);
    expect(mocks.orderFindUnique).not.toHaveBeenCalled();
  });

  it("GET /payments/balance devuelve el saldo", async () => {
    const res = await request(app).get("/payments/balance?order_id=o1").set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ order_id: "o1", amount: 100, paid: 60, balance: 40 });
  });

  it("GET /payments/balance sin order_id da 400", async () => {
    const res = await request(app).get("/payments/balance").set(auth);
    expect(res.status).toBe(400);
  });

  it("GET /payments/balance con envío inexistente da 404", async () => {
    mocks.orderFindUnique.mockResolvedValue(null);
    const res = await request(app).get("/payments/balance?order_id=x").set(auth);
    expect(res.status).toBe(404);
  });
});
