import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const putMock = vi.hoisted(() => vi.fn());
vi.mock("@vercel/blob", () => ({ put: putMock }));

import { app } from "../app.js";

let token: string;

beforeAll(() => {
  process.env.JWT_SECRET = "test-secret";
  token = jwt.sign({ sub: "u1", email: "a@b.c", role: "ADMIN" }, "test-secret");
});

beforeEach(() => {
  putMock.mockReset();
  process.env.BLOB_READ_WRITE_TOKEN = "tok";
});

const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(32),
]);

describe("manejo global de errores", () => {
  it("JSON malformado responde 400 JSON sin stack", async () => {
    const res = await request(app)
      .post("/auth/login")
      .set("Content-Type", "application/json")
      .send('{"email": ');
    expect(res.status).toBe(400);
    expect(res.headers["content-type"]).toMatch(/json/);
    expect(res.body).toEqual({
      status: "error",
      message: "El cuerpo de la petición no es JSON válido.",
    });
    expect(res.text).not.toContain("stack");
    expect(res.text).not.toMatch(/\bat /);
  });

  it("ruta desconocida responde 404 JSON", async () => {
    const res = await request(app).get("/no-existe");
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ status: "error", message: "Ruta no encontrada." });
  });
});

describe("POST /uploads/images", () => {
  const post = (body: Buffer, type: string) =>
    request(app)
      .post("/uploads/images?filename=a.png")
      .set("Authorization", `Bearer ${token}`)
      .set("Content-Type", type)
      .send(body);

  it("PDF responde 400 y no llama a Blob", async () => {
    const res = await post(Buffer.from("%PDF-1.4 hola"), "application/pdf");
    expect(res.status).toBe(400);
    expect(res.body.status).toBe("error");
    expect(putMock).not.toHaveBeenCalled();
  });

  it("Content-Type image/png con bytes de PDF responde 400", async () => {
    const res = await post(Buffer.from("%PDF-1.4 hola"), "image/png");
    expect(res.status).toBe(400);
    expect(putMock).not.toHaveBeenCalled();
  });

  it("archivo de más de 16 MB responde 400 JSON", async () => {
    const res = await post(Buffer.alloc(20 * 1024 * 1024), "image/png");
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/tamaño máximo/);
    expect(putMock).not.toHaveBeenCalled();
  });

  it("sin BLOB_READ_WRITE_TOKEN responde 503 tras validar", async () => {
    delete process.env.BLOB_READ_WRITE_TOKEN;
    const bad = await post(Buffer.from("%PDF-1.4"), "application/pdf");
    expect(bad.status).toBe(400);
    const ok = await post(PNG, "image/png");
    expect(ok.status).toBe(503);
    expect(putMock).not.toHaveBeenCalled();
  });

  it("PNG válido responde 201", async () => {
    putMock.mockResolvedValue({ url: "https://blob/x.png" });
    const res = await post(PNG, "image/png");
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ url: "https://blob/x.png" });
  });
});
