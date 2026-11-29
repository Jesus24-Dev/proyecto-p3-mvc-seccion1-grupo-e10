import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

process.env.JWT_SECRET = "test-secret";

const mocks = vi.hoisted(() => ({ findFirst: vi.fn(), findUnique: vi.fn() }));

vi.mock("../database/prisma", () => ({
  prisma: new Proxy(
    {},
    {
      get: () =>
        new Proxy(
          {},
          {
            get: (_t, method) =>
              method === "findUnique" ? mocks.findUnique : mocks.findFirst,
          },
        ),
    },
  ),
}));

const { app } = await import("../app.js");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.findFirst.mockResolvedValue(null);
  mocks.findUnique.mockResolvedValue(null);
});

describe("GET /tracking/:code", () => {
  it("devuelve 404 JSON para código con byte NUL sin consultar la base", async () => {
    const res = await request(app).get("/tracking/%00");
    expect(res.status).toBe(404);
    expect(res.body.status).toBe("error");
    expect(res.body.message).toMatch(/código de rastreo/);
    expect(mocks.findFirst).not.toHaveBeenCalled();
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });
  it("devuelve 404 para códigos demasiado largos", async () => {
    const res = await request(app).get(`/tracking/${"A".repeat(65)}`);
    expect(res.status).toBe(404);
    expect(mocks.findFirst).not.toHaveBeenCalled();
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });
  it("devuelve 404 para código desconocido válido", async () => {
    const res = await request(app).get("/tracking/DRL-2026-AAAA");
    expect(res.status).toBe(404);
  });
});
