import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const putMock = vi.hoisted(() => vi.fn());
const getMock = vi.hoisted(() => vi.fn());
vi.mock("@vercel/blob", () => ({ put: putMock, get: getMock }));

import { app } from "../app.js";

let token: string;

beforeAll(() => {
  process.env.JWT_SECRET = "test-secret";
  token = jwt.sign({ sub: "u1", email: "a@b.c", role: "ADMIN" }, "test-secret");
});

beforeEach(() => {
  putMock.mockReset();
  getMock.mockReset();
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

  it("PNG válido responde 201 con ruta propia y sube en privado", async () => {
    putMock.mockResolvedValue({ pathname: "packages/a-AbC123.png" });
    const res = await post(PNG, "image/png");
    expect(res.status).toBe(201);
    expect(res.body.url).toBe("/uploads/images/packages/a-AbC123.png");
    expect(putMock).toHaveBeenCalledWith(
      expect.stringMatching(/^packages\//),
      expect.anything(),
      expect.objectContaining({ access: "private", addRandomSuffix: true }),
    );
  });
});

describe("GET /uploads/images/*", () => {
  it("transmite el blob privado con su content-type", async () => {
    const bytes = Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3]);
    getMock.mockResolvedValue({
      statusCode: 200,
      stream: new Response(bytes).body,
      headers: new Headers(),
      blob: { contentType: "image/jpeg", size: bytes.length },
    });
    const res = await request(app)
      .get("/uploads/images/packages/foo-AbC123.jpg")
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on("data", (c: Buffer) => chunks.push(c));
        r.on("end", () => cb(null, Buffer.concat(chunks)));
      });
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("image/jpeg");
    expect(res.headers["cache-control"]).toBe("private, max-age=3600");
    expect(Buffer.from(res.body).equals(bytes)).toBe(true);
    expect(getMock).toHaveBeenCalledWith("packages/foo-AbC123.jpg", {
      access: "private",
    });
  });

  it("pathname con .. responde 404 sin llamar a Blob", async () => {
    const res = await request(app).get("/uploads/images/packages/%2E%2E/x.jpg");
    expect(res.status).toBe(404);
    const res2 = await request(app).get("/uploads/images/packages/a%2F..%2Fb.jpg");
    expect(res2.status).toBe(404);
    expect(getMock).not.toHaveBeenCalled();
  });

  it("pathname fuera de packages/ responde 404", async () => {
    const res = await request(app).get("/uploads/images/otros/x.jpg");
    expect(res.status).toBe(404);
    expect(getMock).not.toHaveBeenCalled();
  });

  it("blob inexistente responde 404 JSON", async () => {
    getMock.mockResolvedValue(null);
    const res = await request(app).get("/uploads/images/packages/nada.jpg");
    expect(res.status).toBe(404);
    expect(res.body.status).toBe("error");
  });
});
