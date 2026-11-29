import request from "supertest";
import jwt from "jsonwebtoken";
import { beforeEach, describe, expect, it, vi } from "vitest";

process.env.JWT_SECRET = "test-secret";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  update: vi.fn(),
  fireOrderCompleted: vi.fn(),
}));

vi.mock("../database/prisma", () => ({
  prisma: { orders: { findUnique: mocks.findUnique, update: mocks.update } },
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
    await request(app).put("/orders/o1").set(auth).send({ status: "COMPLETED" });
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
