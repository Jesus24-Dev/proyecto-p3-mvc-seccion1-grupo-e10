import request from "supertest";
import jwt from "jsonwebtoken";
import { beforeEach, describe, expect, it, vi } from "vitest";

process.env.JWT_SECRET = "test-secret";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  update: vi.fn(),
  scope: { all: true, ids: [] as string[] },
}));

vi.mock("../database/prisma", () => ({
  prisma: { orders: { findUnique: mocks.findUnique, update: mocks.update } },
}));
vi.mock("../features/Auth/agencyScope.js", async (orig) => ({
  ...(await orig<object>()),
  resolveWriteScope: async () => mocks.scope,
  resolveAgencyScope: async () => mocks.scope,
}));

const { app } = await import("../app.js");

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
  share_token: null as string | null,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.scope = { all: true, ids: [] };
  mocks.findUnique.mockResolvedValue(existing);
  mocks.update.mockImplementation(async ({ data }) => ({ ...existing, ...data }));
});

describe("POST /orders/:id/share", () => {
  it("crea el token si falta y devuelve la ruta", async () => {
    const res = await request(app).post("/orders/o1/share").set(auth);
    expect(res.status).toBe(200);
    expect(res.body.share_token).toMatch(/^[0-9a-f]{32}$/);
    expect(res.body.url_path).toBe(`/envio/${res.body.share_token}`);
    expect(mocks.update).toHaveBeenCalledTimes(1);
  });

  it("es idempotente: reutiliza el token existente", async () => {
    mocks.findUnique.mockResolvedValue({ ...existing, share_token: "abc123" });
    const res = await request(app).post("/orders/o1/share").set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ share_token: "abc123", url_path: "/envio/abc123" });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("fuera de alcance da 403", async () => {
    mocks.scope = { all: false, ids: ["zzz"] };
    const res = await request(app).post("/orders/o1/share").set(auth);
    expect(res.status).toBe(403);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("orden inexistente da 404", async () => {
    mocks.findUnique.mockResolvedValue(null);
    const res = await request(app).post("/orders/zzz/share").set(auth);
    expect(res.status).toBe(404);
  });

  it("sin token de sesión da 401", async () => {
    const res = await request(app).post("/orders/o1/share");
    expect(res.status).toBe(401);
  });
});

describe("DELETE /orders/:id/share", () => {
  it("revoca el token", async () => {
    mocks.findUnique.mockResolvedValue({ ...existing, share_token: "abc123" });
    const res = await request(app).delete("/orders/o1/share").set(auth);
    expect(res.status).toBe(204);
    expect(mocks.update.mock.calls[0]![0].data).toEqual({ share_token: null });
  });

  it("fuera de alcance da 403", async () => {
    mocks.scope = { all: false, ids: ["zzz"] };
    const res = await request(app).delete("/orders/o1/share").set(auth);
    expect(res.status).toBe(403);
  });
});

describe("GET /tracking/orders/:token (público)", () => {
  const shared = {
    id: "o1",
    status: "IN_TRANSIT",
    date_received: new Date("2026-01-01"),
    date_arrived: new Date("2026-01-05"),
    amount: 99,
    description: "interno",
    user_id: "u1",
    origin_agency: { name: "Miami", location: "Miami, FL" },
    destination_agency: { name: "Caracas", location: "Caracas, VE" },
    packages: [
      {
        tracking_code: "DRL-1",
        description: "Caja",
        status: "IN_TRANSIT",
        weight_kg: 2,
        image_urls: ["/uploads/a.png", "/uploads/b.png"],
        events: [{ status: "IN_TRANSIT", note: "", created_at: new Date(), agency: { name: "Miami" } }],
      },
    ],
  };

  it("devuelve el envío sin datos personales", async () => {
    mocks.findUnique.mockResolvedValue(shared);
    const res = await request(app).get("/tracking/orders/abc123");
    expect(res.status).toBe(200);
    expect(res.body.origin.name).toBe("Miami");
    expect(res.body.packages[0].image_url).toBe("/uploads/a.png");
    expect(res.body.packages[0].last_event.status).toBe("IN_TRANSIT");
    const json = JSON.stringify(res.body);
    for (const leak of ["amount", "user_id", "email", "phone", "document", "contact", "u1", "interno"]) {
      expect(json).not.toContain(leak);
    }
  });

  it("token revocado o desconocido da 404", async () => {
    mocks.findUnique.mockResolvedValue(null);
    const res = await request(app).get("/tracking/orders/viejo");
    expect(res.status).toBe(404);
    expect(res.body.status).toBe("error");
  });

  it("token con caracteres de control da 404 sin tocar la base", async () => {
    const res = await request(app).get("/tracking/orders/a%00b");
    expect(res.status).toBe(404);
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });
});
