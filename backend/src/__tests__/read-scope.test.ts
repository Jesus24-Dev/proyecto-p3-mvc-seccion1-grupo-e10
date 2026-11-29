import request from "supertest";
import jwt from "jsonwebtoken";
import { beforeEach, describe, expect, it, vi } from "vitest";

process.env.JWT_SECRET = "test-secret";

type Row = { id: string; agency_id: string };
const mocks = vi.hoisted(() => ({
  tags: [] as Row[],
  templates: [] as Row[],
  memberships: [] as { agency_id: string }[],
  packageFindUnique: vi.fn(),
}));

const filterByAgency = (rows: Row[], args?: { where?: { agency_id?: { in?: string[] } } }) => {
  const ids = args?.where?.agency_id?.in;
  return ids ? rows.filter((r) => ids.includes(r.agency_id)) : rows;
};

vi.mock("../database/prisma", () => ({
  prisma: {
    agency_members: { findMany: async () => mocks.memberships },
    tags: { findMany: async (args: never) => filterByAgency(mocks.tags, args) },
    email_templates: { findMany: async (args: never) => filterByAgency(mocks.templates, args) },
    packages: { findUnique: mocks.packageFindUnique },
  },
}));

const { app } = await import("../app.js");

const sign = (role: string) =>
  ({ Authorization: `Bearer ${jwt.sign({ sub: "u1", email: "a@b.c", role }, "test-secret")}` });
const distributor = sign("DISTRIBUTOR");
const admin = sign("ADMIN");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.memberships = [{ agency_id: "A" }];
  mocks.tags = [
    { id: "t1", agency_id: "A" },
    { id: "t2", agency_id: "B" },
  ];
  mocks.templates = [
    { id: "e1", agency_id: "A" },
    { id: "e2", agency_id: "B" },
  ];
  mocks.packageFindUnique.mockImplementation(async (args: { select?: unknown }) => ({
    id: "p1",
    tracking_code: "X",
    contact: { agency_id: "B" },
    ...(args.select ? {} : {}),
  }));
});

describe("lecturas acotadas por agencia", () => {
  it("GET /tags solo devuelve las etiquetas de la agencia del usuario", async () => {
    const res = await request(app).get("/tags").set(distributor);
    expect(res.status).toBe(200);
    expect(res.body.map((t: Row) => t.id)).toEqual(["t1"]);
  });

  it("GET /tags: ADMIN ve todas", async () => {
    const res = await request(app).get("/tags").set(admin);
    expect(res.body).toHaveLength(2);
  });

  it("GET /tags respeta la subcuenta activa", async () => {
    mocks.memberships = [{ agency_id: "A" }, { agency_id: "B" }];
    const res = await request(app).get("/tags").set(distributor).set("X-Active-Agency", "B");
    expect(res.body.map((t: Row) => t.id)).toEqual(["t2"]);
  });

  it("GET /email-templates solo devuelve las plantillas de la agencia del usuario", async () => {
    const res = await request(app).get("/email-templates").set(distributor);
    expect(res.status).toBe(200);
    expect(res.body.map((t: Row) => t.id)).toEqual(["e1"]);
  });

  it("GET /email-templates: ADMIN ve todas", async () => {
    const res = await request(app).get("/email-templates").set(admin);
    expect(res.body).toHaveLength(2);
  });

  it("GET /packages/:id de otra agencia da 404", async () => {
    const res = await request(app).get("/packages/p1").set(distributor);
    expect(res.status).toBe(404);
  });

  it("GET /packages/:id de su agencia da 200", async () => {
    mocks.packageFindUnique.mockResolvedValue({ id: "p1", contact: { agency_id: "A" } });
    const res = await request(app).get("/packages/p1").set(distributor);
    expect(res.status).toBe(200);
  });
});
