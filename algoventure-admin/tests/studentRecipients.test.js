import test from "node:test";
import assert from "node:assert/strict";
import { checkCurrentClass, eligibleStudentIds, selectedStudentIds } from "../src/features/instructor/workspace/studentRecipients.js";

const students = [{ id: "enrollment-1", userId: "a" }, { id: "enrollment-2", userId: "b" }];

test("a new assignment selects every eligible student, while an explicit empty selection stays empty", () => {
  const eligible = eligibleStudentIds(students);
  assert.deepEqual(selectedStudentIds(eligible, null), ["a", "b"]);
  assert.deepEqual(selectedStudentIds(eligible, []), []);
  assert.deepEqual(selectedStudentIds(eligible, ["a"]), ["a"]);
});

test("refreshing enrollment does not silently add someone to an instructor's explicit selection", () => {
  const eligible = eligibleStudentIds([students[0], { id: "enrollment-3", userId: "c" }]);
  assert.deepEqual(selectedStudentIds(eligible, ["a", "b"]), ["a"]);
});

test("a previously assigned challenge recipient is omitted and a classroom with none has no selection", () => {
  const eligible = eligibleStudentIds(students, ["a"]);
  assert.deepEqual(selectedStudentIds(eligible, null), ["b"]);
  assert.deepEqual(selectedStudentIds(eligible, ["a", "b"]), ["b"]);
  assert.deepEqual(selectedStudentIds(eligibleStudentIds([]), null), []);
});

test("new deliveries recheck the class and stop for roster, access and availability changes", async t => {
  const state = { classId: "room", departures: [], students: students.map(row => ({ ...row, classId: "room", name: row.userId })) };
  const fetch = t.mock.method(globalThis, "fetch", async path => {
    assert.equal(path, "/api/instructor/classes/room/roster");
    return Response.json(state);
  });
  const verify = () => checkCurrentClass("room", students, vi => vi);
  await verify();
  state.students[1].unavailable = true;
  assert.deepEqual(eligibleStudentIds(state.students), ["a"]);
  await assert.rejects(verify(), { status: 409 });
  state.students[1].unavailable = false;
  state.students.push({ userId:"new", classId:"room", name:"Bình" });
  await assert.rejects(verify(), /Bình/);
  state.lockedAt = "2028-01-01";
  await assert.rejects(verify(), /tạm khóa/);
  state.lockedAt = null;
  state.exportedAt = "2028-01-01";
  await assert.rejects(verify(), /không còn nhận bài/);
  assert.equal(fetch.mock.callCount(), 5);
});
