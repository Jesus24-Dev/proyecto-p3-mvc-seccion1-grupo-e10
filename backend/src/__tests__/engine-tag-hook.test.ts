import { describe, expect, it, vi } from "vitest";

vi.mock("../features/Notifications/notification.helper.js", () => ({ notify: vi.fn() }));
vi.mock("../features/Automations/engine/events.js", () => ({ emitAutomationUpdate: vi.fn() }));
vi.mock("../features/Automations/engine/executors.js", () => ({
  executeNode: vi.fn(async () => ({ result: "OK", detail: "Etiqueta aplicada", branchId: "out" })),
}));
vi.mock("../features/Automations/engine/context.js", () => ({
  buildContext: vi.fn(async () => ({ contactId: "c1", contactName: "X", tags: [] })),
  emptyContext: vi.fn(),
}));

import { AutomationEngine } from "../features/Automations/engine/engine.js";

describe("engine: gancho tag_added", () => {
  it("informa el flujo que aplicó la etiqueta", async () => {
    const definition = {
      nodes: [
        { id: "t", data: { kind: "trigger", trigger: "tag_added" } },
        { id: "a", data: { kind: "add_tag", tag: "qa-t2" } },
      ],
      edges: [{ id: "e", source: "t", target: "a" }],
    };
    const runRepo = {
      findActiveRun: vi.fn(async () => null),
      createRun: vi.fn(async (d: any) => ({ id: "r1", ...d, started_at: new Date() })),
      updateRun: vi.fn(async () => ({})),
      getRun: vi.fn(async () => ({ id: "r1", automation_id: "B", contact_id: "c1", context: { contactId: "c1", contactName: "X", tags: [] }, current_node_id: "t", status: "RUNNING", trigger: "x", started_at: new Date() })),
      addEvent: vi.fn(async (d: any) => ({ id: "e", ...d, created_at: new Date() })),
      createEvent: vi.fn(async () => ({})),
    } as any;
    const automationRepo = { findById: vi.fn(async () => ({ id: "B", is_active: true, definition })) } as any;
    const engine = new AutomationEngine(runRepo, automationRepo);
    const hook = vi.fn();
    engine.setTagAddedHook(hook);
    await engine.enroll({ automationId: "B", contactId: "c1", trigger: "tag_added" });
    expect(hook).toHaveBeenCalledWith("c1", "qa-t2", "B");
  });
});
