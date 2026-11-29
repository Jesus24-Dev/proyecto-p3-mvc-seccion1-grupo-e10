import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../app.js";
import { AuthRepository } from "../features/Auth/auth.repository.js";

// Usuario ficticio; el repositorio se simula para no necesitar base de datos.
const existing = {
  id: "u1",
  email: "ana@example.com",
  password: "hash",
  role: "USER",
  email_verified: false,
};

describe("tokens de auth no se filtran al llamador anónimo", () => {
  beforeEach(() => {
    vi.spyOn(AuthRepository.prototype, "findUserByEmail").mockImplementation(
      async (email: string) => (email === existing.email ? (existing as any) : null),
    );
    vi.spyOn(AuthRepository.prototype, "setResetToken").mockResolvedValue(
      undefined as any,
    );
    vi.spyOn(AuthRepository.prototype, "setVerificationToken").mockResolvedValue(
      undefined as any,
    );
    // El mailer real llamaría a Resend; lo simulamos.
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, text: async () => "" })),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("forgot-password con RESEND_API_KEY devuelve reset_token null", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    const res = await request(app)
      .post("/auth/forgot-password")
      .send({ email: existing.email });
    expect(res.status).toBe(200);
    expect(res.body.reset_token).toBeNull();
  });

  it("forgot-password sin RESEND_API_KEY (demo) devuelve el token", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const res = await request(app)
      .post("/auth/forgot-password")
      .send({ email: existing.email });
    expect(res.status).toBe(200);
    expect(typeof res.body.reset_token).toBe("string");
  });

  it("resend-verification con correo desconocido responde 200 con token null", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    const res = await request(app)
      .post("/auth/resend-verification")
      .send({ email: "nadie@example.com" });
    expect(res.status).toBe(200);
    expect(res.body.verification_token).toBeNull();
  });

  it("resend-verification con correo existente y mailer real no devuelve token", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    const res = await request(app)
      .post("/auth/resend-verification")
      .send({ email: existing.email });
    expect(res.status).toBe(200);
    expect(res.body.verification_token).toBeNull();
  });

  it("los enlaces ignoran el header Origin", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("FRONTEND_URL", "");
    await request(app)
      .post("/auth/forgot-password")
      .set("Origin", "https://evil.example")
      .send({ email: existing.email });
    const body = String((fetch as any).mock.calls[0][1].body);
    expect(body).not.toContain("evil.example");
    expect(body).toContain("http://localhost:5173/reset/");
  });
});
