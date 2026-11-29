import request from "supertest";
import jwt from "jsonwebtoken";
import { beforeEach, describe, expect, it, vi } from "vitest";

process.env.JWT_SECRET = "test-secret";

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  findUnique: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
}));

vi.mock("../database/prisma", () => ({
  prisma: {
    users: {
      findMany: mocks.findMany,
      findUnique: mocks.findUnique,
      create: mocks.create,
      update: mocks.update,
    },
    audit_logs: { create: vi.fn() },
  },
}));

const { app } = await import("../app.js");

const token = jwt.sign({ sub: "u1", email: "a@b.c", role: "SUPERADMIN" }, "test-secret");
const auth = { Authorization: `Bearer ${token}` };
const SECRETS = ["password", "reset_token", "reset_expires", "magic_token", "magic_expires"];

// Simula Prisma: devuelve solo lo que pide `select` (o todo si no hay select).
const full = {
  id: "u2",
  email: "user@example.com",
  role: "USER",
  password: "$2b$hash",
  email_verified: true,
  verification_token: "vt",
  verification_expires: new Date(),
  reset_token: "rt",
  reset_expires: new Date(),
  magic_token: "mt",
  magic_expires: new Date(),
};
const respond = (args?: { select?: Record<string, boolean> }) => {
  if (!args?.select) return { ...full };
  return Object.fromEntries(
    Object.keys(args.select)
      .filter((k) => args.select![k])
      .map((k) => [k, (full as Record<string, unknown>)[k]]),
  );
};

function expectNoSecrets(body: unknown) {
  const items = Array.isArray(body) ? body : [body];
  for (const item of items) for (const k of SECRETS) expect(item).not.toHaveProperty(k);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.findMany.mockImplementation(async (a) => [respond(a)]);
  mocks.findUnique.mockImplementation(async (a) => respond(a));
  mocks.create.mockImplementation(async (a) => respond(a));
  mocks.update.mockImplementation(async (a) => respond(a));
});

describe("Users: sin secretos en las respuestas", () => {
  it("GET /users", async () => {
    const res = await request(app).get("/users").set(auth);
    expect(res.status).toBe(200);
    expectNoSecrets(res.body);
  });
  it("GET /users/:id", async () => {
    const res = await request(app).get("/users/u2").set(auth);
    expect(res.status).toBe(200);
    expectNoSecrets(res.body);
  });
  it("PUT /users/:id (sin verification_token)", async () => {
    const res = await request(app).put("/users/u2").set(auth).send({ email: "user@example.com" });
    expect(res.status).toBe(200);
    expectNoSecrets(res.body);
    expect(res.body).not.toHaveProperty("verification_token");
  });
  it("POST /users conserva verification_token pero sin otros secretos", async () => {
    const res = await request(app)
      .post("/users")
      .set(auth)
      .send({ email: "new@example.com", password: "Abcdefg1", role: "USER" });
    expect(res.status).toBe(201);
    expectNoSecrets(res.body);
    expect(res.body.verification_token).toBe("vt");
  });
});
