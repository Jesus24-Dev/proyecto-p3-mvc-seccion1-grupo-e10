import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../database/prisma", () => ({
  prisma: { system_config: { findUnique: vi.fn(async () => null) } },
}));

import { sendEmail } from "../shared/mailer.js";

describe("sendEmail: rechazo de Resend", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.RESEND_API_KEY;
  });

  it("incluye el código HTTP y el mensaje, sin la clave", async () => {
    process.env.RESEND_API_KEY = "re_secret_key";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            statusCode: 403,
            message: "You can only send testing emails to your own email address.",
            name: "validation_error",
          }),
          { status: 403 },
        ),
      ),
    );
    vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await sendEmail({ to: "a@b.com", subject: "x", html: "<p>x</p>" });
    expect(result.sent).toBe(false);
    expect(result.error).toBe(
      "Resend rechazó el envío (403): You can only send testing emails to your own email address.",
    );
    expect(result.error).not.toContain("re_secret_key");
  });
});
