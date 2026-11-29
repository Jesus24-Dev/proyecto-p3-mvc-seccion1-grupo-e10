import request from "supertest";
import { describe, expect, it } from "vitest";
import { app } from "../app.js";

describe("app", () => {
  it("GET / responde 200", async () => {
    const res = await request(app).get("/");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });
});
