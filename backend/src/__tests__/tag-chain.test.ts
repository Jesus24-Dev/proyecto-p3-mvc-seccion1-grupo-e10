import { beforeEach, describe, expect, it, vi } from "vitest";

const enrollMock = vi.hoisted(() => vi.fn());
const findAllMock = vi.hoisted(() => vi.fn());
vi.mock("../features/Automations/engine/instance.js", () => ({
  engine: { enroll: enrollMock },
  automationRepo: { findAll: findAllMock },
  runRepo: {},
}));

import { fireTagAdded } from "../features/Automations/engine/domainEvents.js";

const flow = (id: string, trigger: string, tag?: string) => ({
  id,
  is_active: true,
  definition: {
    nodes: [{ id: "t", data: { kind: "trigger", trigger, ...(tag ? { tag } : {}) } }],
    edges: [],
  },
});

beforeEach(() => {
  enrollMock.mockReset();
  findAllMock.mockReset();
});

describe("CP-16 encadenado tag_added", () => {
  it("el evento causado por el propio flujo B no lo reinscribe", async () => {
    findAllMock.mockResolvedValue([flow("B", "tag_added")]);
    await fireTagAdded("c1", "qa-t2", "B");
    expect(enrollMock).not.toHaveBeenCalled();
  });

  it("un evento causado por otro flujo (A) sí inscribe a B", async () => {
    findAllMock.mockResolvedValue([flow("B", "tag_added")]);
    await fireTagAdded("c1", "qa-t1", "A");
    expect(enrollMock).toHaveBeenCalledTimes(1);
  });

  it("un evento externo (sin flujo de origen) sí inscribe", async () => {
    findAllMock.mockResolvedValue([flow("B", "tag_added")]);
    await fireTagAdded("c1", "qa-t1");
    expect(enrollMock).toHaveBeenCalledTimes(1);
  });

  it("respeta el filtro de etiqueta del disparador", async () => {
    findAllMock.mockResolvedValue([flow("B", "tag_added", "VIP")]);
    await fireTagAdded("c1", "otra");
    expect(enrollMock).not.toHaveBeenCalled();
    await fireTagAdded("c1", " vip ");
    expect(enrollMock).toHaveBeenCalledTimes(1);
  });
});
