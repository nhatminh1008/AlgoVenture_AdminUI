import { pendingSchedule, scheduledNotice } from "../src/features/admin/settings/maintenanceSettings.js";
import { lessonMaintenanceDraft, lessonMaintenanceChange } from "../src/features/admin/lessons/lessonMaintenance.js";
import test from "node:test";
import assert from "node:assert/strict";
import {maintenanceChange, maintenanceLocalTime} from "../src/features/admin/settings/maintenanceSettings.js";

const now = Date.parse("2026-12-03T00:00:00Z");
test("lesson maintenance estimates are optional, UTC+7, and cleared on return to service", () => {
  const lesson = { status: "Publish" };
  const initial = lessonMaintenanceDraft(lesson);
  const draft = { ...initial, estimatedEnd: "2026-12-03T08:15" };
  const change = lessonMaintenanceChange(lesson, "Unpublished", draft, now);
  assert.deepEqual(change, { payload: {
    sceneVersion: 1, compatibleWithPrevious: true, maintenanceEstimatedEndAt: "2026-12-03T01:15:00.000Z",
  }, errors: {} });
  assert.equal(lessonMaintenanceDraft(change.payload).estimatedEnd, draft.estimatedEnd);
  assert.equal(lessonMaintenanceChange(lesson, "Unpublished", initial, now).payload.maintenanceEstimatedEndAt, null);
  const past = { ...initial, estimatedEnd: "2026-12-03T06:15" };
  assert.ok(lessonMaintenanceChange(lesson, "Unpublished", past, now).errors.maintenanceEstimatedEndAt);
  assert.deepEqual(lessonMaintenanceChange({ ...lesson, status: "Unpublished" }, "Publish", past, now).errors, {});
  assert.equal(lessonMaintenanceChange(lesson, "Publish", draft, now).payload.maintenanceEstimatedEndAt, null);
});

test("only paused lessons can switch to a higher scene version and incompatibility is explicit", () => {
  const lesson = { status: "Unpublished", sceneVersion: 4 };
  const draft = { ...lessonMaintenanceDraft(lesson), replace: true };
  assert.deepEqual(lessonMaintenanceChange(lesson, "Publish", draft, now).payload,
    { sceneVersion: 5, compatibleWithPrevious: true, maintenanceEstimatedEndAt: null });
  assert.ok(lessonMaintenanceChange({ ...lesson, status: "Publish" }, "Unpublished", draft, now).errors.sceneVersion);
  for (const nextVersion of [null, "", "1", "4", -1, "4.5", "x", 2147483648])
    assert.ok(lessonMaintenanceChange(lesson, "Publish", { ...draft, nextVersion }, now).errors.sceneVersion);
  const incompatible = { ...draft, nextVersion: "7", compatible: false };
  for (const status of ["Unpublished", "Publish"]) {
    const result = lessonMaintenanceChange(lesson, status, incompatible, now);
    assert.deepEqual(result.errors, {});
    assert.equal(result.payload.sceneVersion, 7);
    assert.equal(result.payload.compatibleWithPrevious, false);
  }
  assert.deepEqual(lessonMaintenanceChange(lesson, "Publish", { ...incompatible, replace: false }, now).payload,
    { sceneVersion: 4, compatibleWithPrevious: true, maintenanceEstimatedEndAt: null });
});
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

test("an unacknowledged maintenance notice keeps its id until the matching send succeeds", () => {
  const items = new Map();
  const storage = { getItem: key => items.get(key), setItem: (key, id) => items.set(key, id), removeItem: key => items.delete(key) };
  const draft = { start: "2098-01-02T20:00", end: "2098-01-02T21:00", message: "Bảo trì" };
  const send = (changes = {}, owner = "admin") => pendingSchedule(owner, scheduledNotice({ ...draft, ...changes }), storage);
  const original = send();
  const retry = send({ message: "  Bảo trì  " });
  assert.match(original.payload.eventId, /^[0-9a-f-]{36}$/);
  assert.deepEqual(original.payload, retry.payload);
  assert.notEqual(send({}, "different").payload.eventId, original.payload.eventId);
  assert.notEqual(send({ message: "Đổi lịch" }).payload.eventId, original.payload.eventId);
  assert.notEqual(send({ end: "2098-01-02T22:00" }).payload.eventId, original.payload.eventId);
  retry.acknowledge();
  const next = send();
  assert.notEqual(next.payload.eventId, original.payload.eventId);
  original.acknowledge();
  assert.deepEqual(send().payload, next.payload);
  next.acknowledge();
  const blocked = { getItem() { throw new Error("storage blocked"); } };
  const sendPrivate = () => pendingSchedule("admin", scheduledNotice(draft), blocked);
  const privateRetry = sendPrivate();
  assert.deepEqual(sendPrivate().payload, privateRetry.payload);
  privateRetry.acknowledge();
  assert.notEqual(sendPrivate().payload.eventId, privateRetry.payload.eventId);
});

test("maintenance schedules use future UTC+7 instants and never toggle immediate maintenance", () => {
  const schedule = { start: "2029-01-12T08:00", end: "2029-01-12T10:00", message: "   Bảo trì  " };
  const now = Date.parse("2029-01-12T00:00:00Z");
  assert.deepEqual(scheduledNotice(schedule, now), {
    startsAt: "2029-01-12T01:00:00.000Z", endsAt: "2029-01-12T03:00:00.000Z", message: "Bảo trì",
  });
  for (const invalid of [{ end: schedule.start }, { start: "2029-01-12T07:00" }, { end: "2029-02-31T10:00" }, { message: "  " }])
    assert.throws(() => scheduledNotice({ ...schedule, ...invalid }, now));
});
