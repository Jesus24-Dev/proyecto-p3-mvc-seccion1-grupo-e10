import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authHeader } from "./helpers/auth";

const mocks = vi.hoisted(() => ({
  recordAudit: vi.fn(),
  sendEmail: vi.fn(),
  scope: { all: true, ids: [] as string[] },
}));

vi.mock("../database/prisma", () => ({ prisma: {} }));
vi.mock("../features/Audit/audit.helper.js", () => ({ recordAudit: mocks.recordAudit }));
vi.mock("../shared/mailer.js", async (orig) => ({
  ...(await orig<object>()),
  sendEmail: mocks.sendEmail,
  getSupportEmail: async () => null,
}));
vi.mock("../features/Auth/agencyScope.js", async (orig) =>
  (await import("./helpers/scope")).agencyScopeMock(await orig<object>(), () => mocks.scope));

const { app } = await import("../app.js");
const { AutomationService } = await import("../features/Automations/automation.service.js");
const { AutomationRunRepository } = await import("../features/Automations/automation.run.repository.js");
const S = AutomationService.prototype as any;
const R = AutomationRunRepository.prototype as any;

const AUTOMATION_ID = "11111111-1111-4111-8111-111111111111";
const CONTACT_ID = "22222222-2222-4222-8222-222222222222";
const auth = authHeader();

const definition = {
  nodes: [
    { id: "t", data: { kind: "trigger", trigger: "manual" } },
    { id: "w", data: { kind: "wait", amount: 2, unit: "days" } },
    { id: "n", data: { kind: "create_note", body: "Hola {{nombre}}", note_kind: "NOTE" } },
    { id: "c", data: { kind: "condition", field: "tag", operator: "equals", value: "vip" } },
    { id: "e", data: { kind: "send_email", email_mode: "custom", subject: "Hola {{nombre}}", body: "Tu paquete {{paquete}}" } },
    { id: "wa", data: { kind: "send_whatsapp", message: "hola" } },
    { id: "s", type: "note", data: { kind: "trigger" } },
  ],
  edges: [
    { id: "e1", source: "t", target: "w" },
    { id: "e2", source: "w", target: "n" },
    { id: "e3", source: "n", target: "e" },
  ],
};

const contact = {
  id: CONTACT_ID,
  first_name: "Ana",
  last_name: "Pérez",
  phone: "555",
  tags: ["vip"],
  agency_id: "ag1",
  user: { email: "ana@example.com" },
  packages: [{ tracking_code: "TRK1", description: "Caja <b>roja</b>", status: "CREATED", order: { status: "CREATED", origin_agency: { name: "Sede" } } }],
};

const url = (nodeId: string) => `/automations/${AUTOMATION_ID}/steps/${nodeId}/test`;
const post = (nodeId: string, body: object = { contact_id: CONTACT_ID }) =>
  request(app).post(url(nodeId)).set(auth).send(body);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.scope = { all: true, ids: [] };
  mocks.sendEmail.mockResolvedValue({ sent: true, simulated: false });
  S.getAutomationById = vi.fn().mockResolvedValue({ id: AUTOMATION_ID, agency_id: "ag1", definition });
  R.loadContact = vi.fn().mockResolvedValue(contact);
  R.createContactNote = vi.fn().mockResolvedValue({});
  R.appendTag = vi.fn().mockResolvedValue(true);
  R.createRun = vi.fn();
  R.findActiveRun = vi.fn().mockResolvedValue(null);
  R.addEvent = vi.fn();
  R.updateRun = vi.fn();
});

const noRunCreated = () => {
  expect(R.createRun).not.toHaveBeenCalled();
  expect(R.addEvent).not.toHaveBeenCalled();
  expect(R.updateRun).not.toHaveBeenCalled();
};

describe("POST /automations/:id/steps/:nodeId/test", () => {
  it("ejecuta solo el nodo objetivo, sin inscribir ni seguir aristas", async () => {
    const res = await post("n");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ result: "OK", detail: "Nota creada en la ficha" });
    expect(R.createContactNote).toHaveBeenCalledTimes(1);
    expect(R.createContactNote).toHaveBeenCalledWith(CONTACT_ID, "NOTE", "Hola Ana");
    expect(mocks.sendEmail).not.toHaveBeenCalled(); // el nodo siguiente (e) no corre
    noRunCreated();
    expect(mocks.recordAudit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: "automation.test_step", entity: "automation", entity_id: AUTOMATION_ID, agency_id: "ag1" }),
    );
  });

  it("omite la espera", async () => {
    const res = await post("w");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ result: "INFO", detail: "La espera se omite en la prueba" });
    noRunCreated();
  });

  it("rechaza disparadores con 400", async () => {
    const res = await post("t");
    expect(res.status).toBe(400);
    expect(res.body.message).toBe("Los disparadores no se prueban; usa Ejecutar");
    noRunCreated();
  });

  it("devuelve la rama de una condición sin ejecutar nada más", async () => {
    const res = await post("c");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ result: "INFO", detail: expect.stringContaining("Sí") });
    expect(R.createContactNote).not.toHaveBeenCalled();
    noRunCreated();
  });

  it("canales desactivados devuelven INFO", async () => {
    const res = await post("wa");
    expect(res.body).toEqual({ result: "INFO", detail: "Canal no disponible: solo correo" });
  });

  it("404 si el nodo no existe o es una nota adhesiva", async () => {
    expect((await post("zzz")).status).toBe(404);
    expect((await post("s")).status).toBe(404);
  });

  it("404 si la automatización o el contacto no existen", async () => {
    S.getAutomationById = vi.fn().mockResolvedValue(null);
    expect((await post("n")).status).toBe(404);
    S.getAutomationById = vi.fn().mockResolvedValue({ id: AUTOMATION_ID, agency_id: "ag1", definition });
    R.loadContact = vi.fn().mockResolvedValue(null);
    expect((await post("n")).status).toBe(404);
    expect(R.createContactNote).not.toHaveBeenCalled();
  });

  it("400 sin contact_id válido", async () => {
    expect((await post("n", {})).status).toBe(400);
    expect((await post("n", { contact_id: "x" })).status).toBe(400);
  });

  it("403 si el flujo es de otra agencia", async () => {
    mocks.scope = { all: false, ids: ["otra"] };
    const res = await post("n");
    expect(res.status).toBe(403);
    expect(R.createContactNote).not.toHaveBeenCalled();
  });

  it("403 si el contacto es de otra agencia", async () => {
    mocks.scope = { all: false, ids: ["ag1"] };
    R.loadContact = vi.fn().mockResolvedValue({ ...contact, agency_id: "otra" });
    const res = await post("n");
    expect(res.status).toBe(403);
    expect(R.createContactNote).not.toHaveBeenCalled();
  });

  it("correo: envía y devuelve vista previa con variables resueltas y escapadas", async () => {
    const res = await post("e");
    expect(res.status).toBe(200);
    expect(res.body.result).toBe("OK");
    expect(res.body.preview.subject).toBe("Hola Ana");
    expect(res.body.preview.html).toContain("Dr-Logistics-CA"); // plantilla compartida
    expect(res.body.preview.html).toContain("Tu paquete Caja &lt;b&gt;roja&lt;/b&gt;");
    expect(res.body.preview.html).not.toContain("<b>roja</b>");
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
    expect(mocks.sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: "ana@example.com", subject: "Hola Ana" }));
    noRunCreated();
  });

  it("correo con error de envío devuelve ERROR y aun así la vista previa", async () => {
    mocks.sendEmail.mockResolvedValue({ sent: false, simulated: false, error: "Resend dice no" });
    const res = await post("e");
    expect(res.body.result).toBe("ERROR");
    expect(res.body.detail).toContain("Resend dice no");
    expect(res.body.preview.subject).toBe("Hola Ana");
  });
});
