import { describe, expect, it } from "vitest";
import { shouldSeed } from "../database/seeders/seed-guard.js";

describe("shouldSeed", () => {
  it("siembra cuando la base de datos está vacía", () => {
    expect(shouldSeed({ existingUsers: 0, force: false })).toBe(true);
  });

  it("omite el seed cuando ya existen usuarios", () => {
    expect(shouldSeed({ existingUsers: 3, force: false })).toBe(false);
  });

  it("siembra aunque existan usuarios si force es true", () => {
    expect(shouldSeed({ existingUsers: 3, force: true })).toBe(true);
  });
});
