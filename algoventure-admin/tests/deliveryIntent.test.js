import test from "node:test";
import assert from "node:assert/strict";
import { pendingDelivery, unresolvedChallengeDelivery, unresolvedQuizDelivery } from "../src/features/instructor/assignments/deliveryIntent.js";
import { workSettings } from "../src/features/instructor/workspace/classroomWorkPolicy.js";

function browserSession() {
  const data = new Map();
  return {
    get length() { return data.size; },
    key: index => Array.from(data.keys())[index],
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  };
}

const delivery = { assignmentTemplateId: "template", due: "2099-12-01", recipientUserIds: ["b", "a"] };

test("a reload with a changed roster recovers the exact unacknowledged quiz before a new delivery", () => {
  const session = browserSession();
  const original = { quizTemplateId: "quiz", due: "2025-01-01", dueTime: "09:30", recipientUserIds: ["a", "b"] };
  pendingDelivery(session, "teacher", "room", original, () => "original");
  const recover = () => unresolvedQuizDelivery(session, "teacher", "room", "quiz");
  assert.equal(unresolvedQuizDelivery(session, "other", "room", "quiz"), null);
  assert.equal(unresolvedQuizDelivery(session, "teacher", "other", "quiz"), null);
  assert.equal(unresolvedQuizDelivery(session, "teacher", "room", "other"), null);
  const retry = recover();
  assert.equal(retry.id, "original");
  assert.deepEqual(retry.values, original);
  retry.acknowledge();
  assert.equal(recover(), null);
  const changed = { ...original, recipientUserIds: ["a", "c"], due: null, dueTime: null };
  pendingDelivery(session, "teacher", "room", changed, () => "next");
  assert.deepEqual(recover().values, changed);
  recover().acknowledge();
  assert.equal(pendingDelivery(session, "teacher", "room", changed, () => "intentional").id, "intentional");
});

test("pending delivery keeps its ID across retries and reload until the server acknowledges it", () => {
  const session = browserSession();
  const initial = pendingDelivery(session, "instructor", "class", delivery, () => "first-id");
  const retry = pendingDelivery(session, "instructor", "class", delivery, () => "unused");
  const afterReload = pendingDelivery(session, "instructor", "class",
    { ...delivery, recipientUserIds: ["a", "b"] }, () => "unused");
  assert.equal(retry.id, initial.id);
  assert.equal(afterReload.id, initial.id);
  afterReload.acknowledge();
  assert.equal(pendingDelivery(session, "instructor", "class", delivery, () => "new-intent").id, "new-intent");
  initial.acknowledge();
  assert.equal(pendingDelivery(session, "instructor", "class", delivery, () => "unused").id, "new-intent");
});

test("instructor, classroom, template, due date and recipient changes are independent intents", () => {
  const session = browserSession();
  let sequence = 0;
  const get = (owner, classroom, values) =>
    pendingDelivery(session, owner, classroom, values, () => String(++sequence)).id;
  const ids = [
    get("instructor", "class", delivery),
    get("other", "class", delivery),
    get("instructor", "another-class", delivery),
    get("instructor", "class", { ...delivery, assignmentTemplateId: "another-template" }),
    get("instructor", "class", { ...delivery, due: "2099-12-02" }),
    get("instructor", "class", { ...delivery, dueTime: "21:30" }),
    get("instructor", "class", { ...delivery, recipientUserIds: ["a"] }),
  ];
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(get("instructor", "class", delivery), ids[0]);
  assert.equal(get("instructor", "class", { ...delivery, maxAttempts: 9, allowRetake: true }), ids[0]);
});

test("classroom work sends the deadline time with a date and omits legacy attempt options", () => {
  assert.deepEqual(workSettings({ ...delivery, dueTime: "00:00", maxAttempts: 9, allowRetake: true }),
    { dueTime: "00:00" });
  assert.deepEqual(workSettings({ ...delivery, dueTime: " " }), { dueTime: null });
  assert.deepEqual(workSettings({ due: "", dueTime: "21:30" }), { dueTime: null });
});

test("quiz retries do not share request IDs with challenge sets or deliveries to another class", () => {
  const session = browserSession();
  const quiz = { quizTemplateId: delivery.assignmentTemplateId, due: delivery.due, recipientUserIds: delivery.recipientUserIds };
  assert.equal(pendingDelivery(session, "instructor", "class", delivery, () => "challenge").id, "challenge");
  const first = pendingDelivery(session, "instructor", "class", quiz, () => "quiz");
  assert.equal(pendingDelivery(session, "instructor", "class", quiz, () => "unused").id, "quiz");
  assert.equal(pendingDelivery(session, "instructor", "other-class", quiz, () => "other-quiz").id, "other-quiz");
  first.acknowledge();
  assert.equal(pendingDelivery(session, "instructor", "class", quiz, () => "new-quiz").id, "new-quiz");
});

test("a quiz timer is preserved on retry and a separate duration receives its own request", () => {
  const session = browserSession();
  const values = { quizTemplateId: "q", due: "2029-02-05", dueTime: null, recipientUserIds: ["a"], durationMinutes: 35 };
  pendingDelivery(session, "u", "c", values, () => "first");
  assert.deepEqual(unresolvedQuizDelivery(session, "u", "c", "q").values, values);
  assert.equal(pendingDelivery(session, "u", "c", { ...values, durationMinutes: 20 }, () => "second").id, "second");
});

test("a challenge retry preserves the original roster, date and request ID across reloads", () => {
  const session = browserSession();
  const values = { ...delivery, dueTime: "21:01" };
  const original = pendingDelivery(session, "teacher", "room", values);
  const retry = unresolvedChallengeDelivery(session, "teacher", "room", values.assignmentTemplateId);
  assert.equal(retry.id, original.id);
  assert.deepEqual(retry.values, { ...values, recipientUserIds: ["a","b"] });
  assert.equal(unresolvedQuizDelivery(session, "teacher", "room", values.assignmentTemplateId), null);
  retry.acknowledge();
  assert.equal(unresolvedChallengeDelivery(session, "teacher", "room", values.assignmentTemplateId), null);
});
