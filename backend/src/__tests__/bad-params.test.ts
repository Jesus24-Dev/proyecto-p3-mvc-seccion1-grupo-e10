import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { signToken } from "./helpers/auth";
import { app } from "../app.js";

let token: string;
beforeAll(() => {
  token = signToken();
});

describe("parámetros inválidos", () => {
  it("percent-encoding inválido responde 400 JSON", async () => {
    const res = await request(app).get("/tracking/%E0%A4%A");
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      status: "error",
      message: "La URL contiene caracteres no válidos.",
    });
  });

  it.each(["/packages/%00", "/orders/%00x"])("%s con NUL responde 404", async (url) => {
    const res = await request(app).get(url).set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(404);
    expect(res.headers["content-type"]).toMatch(/json/);
  });
});
