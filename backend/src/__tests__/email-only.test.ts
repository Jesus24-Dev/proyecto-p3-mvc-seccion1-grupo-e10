import { describe, expect, it, vi } from "vitest";

vi.mock("../features/Notifications/notification.helper.js", () => ({ notify: vi.fn() }));
const { sendEmail } = vi.hoisted(() => ({
  sendEmail: vi.fn(async (_input: any) => ({ sent: true, simulated: true })),
}));
vi.mock("../shared/mailer.js", () => ({
  sendEmail,
  getSupportEmail: vi.fn(async () => "soporte@drlogistics.test"),
}));

import { executeNode } from "../features/Automations/engine/executors.js";
import { emptyContext } from "../features/Automations/engine/context.js";
import {
  escapeHtml,
  renderEmailLayout,
  textToHtml,
} from "../shared/emailLayout.js";

const repo = { findEmailTemplate: vi.fn() } as any;

describe("canales retirados", () => {
  it.each(["send_whatsapp", "send_instagram", "send_messenger"])(
    "%s se omite sin error",
    async (kind) => {
      const result = await executeNode({ kind, message: "hola" } as any, emptyContext(), repo);
      expect(result.result).toBe("INFO");
      expect(result.detail).toBe("Canal no disponible: solo correo");
      expect(result.branchId).toBe("out");
    },
  );
});

describe("send_email", () => {
  it("escapa el mensaje y lo envuelve en la plantilla", async () => {
    sendEmail.mockClear();
    const ctx = emptyContext();
    ctx.vars.email = "a@b.com";
    ctx.vars.nombre = "<script>alert(1)</script>";
    const result = await executeNode(
      { kind: "send_email", subject: "Hola", body: "Hola {{nombre}} & 1 < 2" } as any,
      ctx,
      repo,
    );
    expect(result.result).toBe("OK");
    const html = (sendEmail.mock.calls[0] as any)[0].html as string;
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("&amp; 1 &lt; 2");
    expect(html).toContain("Dr-Logistics-CA");
    expect(html).toContain("soporte@drlogistics.test");
  });
});

describe("layout", () => {
  it("envuelve el contenido con cabecera, preheader y pie", () => {
    const html = renderEmailLayout({ preheader: "Vista previa", bodyHtml: textToHtml("Línea 1\nLínea 2"), cta: { label: "Ir", url: "https://x.test/?a=1&b=2" } });
    expect(html).toContain("Dr-Logistics-CA");
    expect(html).toContain("Vista previa");
    expect(html).toContain('width="600"');
    expect(html).toContain("Línea 1<br>Línea 2");
    expect(html).toContain("a=1&amp;b=2");
  });
  it("escapeHtml neutraliza etiquetas y comillas", () => {
    expect(escapeHtml(`<a href="x">'`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;");
  });
});
