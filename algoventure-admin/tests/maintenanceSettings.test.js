import test from "node:test";
import assert from "node:assert/strict";
import {maintenanceChange, maintenanceLocalTime} from "../src/features/admin/settings/maintenanceSettings.js";

const now = Date.parse("2026-12-03T00:00:00Z");
test("maintenance requires a reason, preserves an optional end and uses Vietnam time", () => {
  assert.ok(maintenanceChange(true, "  ", "", now).errors.maintenanceReason);
  assert.ok(maintenanceChange(true, "A".repeat(501), "", now).errors.maintenanceReason);
  assert.deepEqual(maintenanceChange(true, "  Database upgrade  ", "", now), {
    payload: {maintenance: true, maintenanceReason: "Database upgrade", maintenanceEstimatedEndAt: null}, errors: {},
  });
  const result = maintenanceChange(true, "Upgrade", "2026-12-03T09:30", now);
  assert.equal(result.payload.maintenanceEstimatedEndAt, "2026-12-03T02:30:00.000Z");
  assert.equal(maintenanceLocalTime(result.payload.maintenanceEstimatedEndAt), "2026-12-03T09:30");
});
test("invalid or elapsed estimates are rejected but cannot prevent disabling maintenance", () => {
  for (const end of ["2026-02-31T10:00", "not-a-date", "2026-12-03T06:59"]) {
    assert.ok(maintenanceChange(true, "Upgrade", end, now).errors.maintenanceEstimatedEndAt);
  }
  assert.deepEqual(maintenanceChange(false, "", "not-a-date", now), {payload: {maintenance: false}, errors: {}});
});
