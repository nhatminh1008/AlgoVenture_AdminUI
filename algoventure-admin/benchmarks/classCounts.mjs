// Run with node benchmarks/classCounts.mjs. Only the directory counts are timed.
import assert from "node:assert/strict";
import { buildClassIndex } from "../src/features/instructor/workspace/classIndex.js";

const classes = Array.from({ length: 100 }, (_, i) => ({ id: "c" + i }));
const records = count => Array.from({ length: count }, (_, id) => ({ id, classId: classes[id % classes.length].id }));
const students = records(10_000), assignments = records(2_000), quizzes = records(1_000);
const pages = Array.from({ length: 100 }, (_, i) => classes.slice((i % 10) * 10, (i % 10 + 1) * 10));

function repeatedScans() {
  let total = 0;
  for (const visible of pages) {
    const classIds = new Set(classes.map(item => item.id));
    total += students.filter(student => classIds.has(student.classId)).length;
    for (const item of visible) {
      total += students.filter(student => student.classId === item.id).length;
      total += [...assignments, ...quizzes].filter(set => set.classId === item.id).length;
    }
  }
  return total;
}

function indexed() {
  const { classData, enrollmentCount } = buildClassIndex({ classes, students, assignments, quizzes });
  let total = 0;
  for (const visible of pages) {
    total += enrollmentCount;
    for (const item of visible) {
      total += classData(item.id).students.length;
      const entry = classData(item.id);
      total += entry.assignments.length + entry.quizzes.length;
    }
  }
  return total;
}

const samples = new Map([[repeatedScans, []], [indexed, []]]);
for (let trial = -3; trial < 15; trial++) {
  for (const run of trial % 2 ? [indexed, repeatedScans] : [repeatedScans, indexed]) {
    const start = performance.now();
    const result = run();
    const elapsed = performance.now() - start;
    assert.equal(result, 1_130_000);
    if (trial >= 0) samples.get(run).push(elapsed);
  }
}
for (const [run, times] of samples) console.log(run.name, times.sort((a, b) => a - b)[7].toFixed(3), "ms median");
