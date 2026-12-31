import { buildChallengeTemplate, hasStageSelection, isStagedLesson } from "../src/features/instructor/assignments/challengeTemplate.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { startingOrderError, startingOrderFieldErrors } from "../src/shared/curriculum/sortOrder.js";

test("sorting challenge starting values require an inversion in the selected direction", () => {
  assert.match(startingOrderError([1, 2, 2, 4], "ascending"), /tăng dần/);
  assert.equal(startingOrderError([1, 2, 2, 4], "descending"), "");
  assert.match(startingOrderError([4, 2, 2, 1], "descending"), /giảm dần/);
  assert.equal(startingOrderError([4, 2, 2, 1], "ascending"), "");
  for (const direction of ["ascending", "descending", "random"]) {
    assert.ok(startingOrderError([2, 2, 2], direction));
    assert.equal(startingOrderError([3, 1, 2], direction), "");
    assert.equal(startingOrderError(undefined, direction), "");
  }
  assert.ok(startingOrderError([1, 2, 3], "random"));
  assert.ok(startingOrderError([3, 2, 1], "random"));
});

test("delivery errors identify only the relevant sorting fields", () => {
  const fields = { "algorithmConfigs.bubble.input": "error", "algorithmConfigs.stack-push.input": "other", title: "other" };
  assert.deepEqual(startingOrderFieldErrors(fields), { bubble: "error" });
});

test("challenge template normalizes selected configs without mutating the draft", () => {
  const form = {
    title: "  Practice  ", description: "Examples", lessonIds: ["selection", "stack-pop"],
    lessonConfigs: {
      selection: { timeLimitSeconds: 60, difficulty: "medium", input: "3, 1, 2" },
      "stack-pop": { timeLimitSeconds: 45, difficulty: "hard", input: [-1, 3] },
      bubble: { timeLimitSeconds: 0, input: "invalid" },
    },
  };
  const original = structuredClone(form);
  assert.deepEqual(buildChallengeTemplate(form, { selection: "ascending" }), {
    title: "Practice", description: "Examples", algorithmIds: ["selection", "stack-pop"],
    algorithmConfigs: {
      selection: { timeLimitSeconds: 60, input: [3, 1, 2] },
      "stack-pop": { timeLimitSeconds: 45, input: [-1, 3] },
    },
  });
  assert.deepEqual(form, original);
});

test("challenge template validates the starting order and duration before a write", () => {
  const form = { title: "Practice", lessonIds: ["selection"], lessonConfigs: {
    selection: { timeLimitSeconds: 60, input: "1, 2, 3" },
  } };
  assert.throws(() => buildChallengeTemplate(form, { selection: "ascending" }), /tăng dần/);
  form.lessonConfigs.selection.timeLimitSeconds = 29;
  assert.throws(() => buildChallengeTemplate(form), /30 giây/);
});
test("staged lessons retain legacy timers when converted to per-stage configuration", () => {
  const staged = ["matrix", "matrix-transpose", "matrix-bfs", "linked-list", "linked-search", "tree-dfs", "bst-search"];
  for (const id of staged) assert.equal(isStagedLesson(id), true, id);
  for (const id of ["linear", "binary", "bfs", "dfs", "graph-basics", "dijkstra", "bubble", "queue-mixed"])
    assert.equal(isStagedLesson(id), false, id);
  const lessonConfigs = Object.fromEntries(staged.map(id => [id, { difficulty: "hard", timeLimitSeconds: 123 }]));
  const template = buildChallengeTemplate({ title: "Timer", lessonIds: staged, lessonConfigs });
  for (const id of staged) assert.deepEqual(template.algorithmConfigs[id].stages, [1, 2, 3].map(stage => ({stage, timeLimitSeconds: 123})));
});

test("mixed Stack and Queue accept independent difficulty selections and keep per-attempt clocks across edits", () => {
  for (const id of ["stack-mixed", "queue-mixed"]) {
    assert.equal(hasStageSelection(id), true);
    const form = { title: "Practice", lessonIds: [id], lessonConfigs: {
      [id]: { difficulty: "medium", timeLimitSeconds: 135 },
    } };
    const legacy = buildChallengeTemplate(form).algorithmConfigs[id];
    assert.deepEqual(legacy.stages, [{ stage: 2, timeLimitSeconds: 135 }]);
    for (const first of [1, 2]) {
      form.lessonConfigs[id] = { ...legacy, stages: [{ stage: 3 }, { stage: first, timeLimitSeconds: 120 }] };
      const { algorithmConfigs } = buildChallengeTemplate(form);
      assert.deepEqual(algorithmConfigs[id].stages, [{ stage: first, timeLimitSeconds: 120 }, { stage: 3, timeLimitSeconds: 300 }]);
      assert.equal(algorithmConfigs[id].difficulty, first === 1 ? "easy" : "medium");
      assert.deepEqual(buildChallengeTemplate({ ...form, lessonConfigs: algorithmConfigs }).algorithmConfigs, algorithmConfigs);
    }
    form.lessonConfigs[id].stages = [];
    assert.throws(() => buildChallengeTemplate(form), /ít nhất một chặng/);
  }
});

test("single collection operations and instructor input keep only a single timer", () => {
  for (const id of ["stack-push", "stack-pop", "stack-peek", "queue-enqueue", "queue-dequeue", "queue-peek"]) {
    assert.equal(hasStageSelection(id), false);
    const { algorithmConfigs } = buildChallengeTemplate({ title: "Operations", lessonIds: [id] });
    assert.deepEqual(algorithmConfigs[id], { timeLimitSeconds: 300, difficulty: "easy" });
  }
  assert.equal(hasStageSelection("bubble", { input: "2, 1" }), false);
});

test("non-adjacent stages keep their own timers and each algorithm is independent", () => {
  const form = { title: "Set", lessonIds: ["bubble", "selection", "bst-search", "queue-dequeue"], lessonConfigs: {
    bubble: { stages: [{ stage: 3, timeLimitSeconds: 180 }, { stage: 1 }] },
    "bst-search": { stages: [{ stage: 3, timeLimitSeconds: 350 }] },
  } };
  const { algorithmConfigs } = buildChallengeTemplate(form);
  assert.deepEqual(algorithmConfigs.bubble.stages, [{stage: 1, timeLimitSeconds: 300}, {stage: 3, timeLimitSeconds: 180}]);
  assert.deepEqual(algorithmConfigs.selection.stages, [{stage: 1, timeLimitSeconds: 300}]);
  assert.deepEqual(algorithmConfigs["bst-search"].stages, [{stage: 3, timeLimitSeconds: 350}]);
  assert.equal(algorithmConfigs["queue-dequeue"].stages, undefined);
  assert.equal(algorithmConfigs["queue-dequeue"].timeLimitSeconds, 300);
  form.lessonConfigs.bubble.input = "3, 1, 2";
  assert.deepEqual(buildChallengeTemplate(form).algorithmConfigs.bubble, { input: [3, 1, 2], timeLimitSeconds: 300 });
  for (const stages of [[], [{stage: 1},{stage: 1}], [{stage: 4}], [{stage: 2, timeLimitSeconds: 0}]]) {
    form.lessonConfigs.bubble = { stages };
    assert.throws(() => buildChallengeTemplate(form));
  }
});
