import { mayAssign } from "./assessmentPolicy.js";

const emptyClass = { students: [], assignments: [], quizzes: [] };

// Keep references to the original records in API order, including archived work.
export function buildClassIndex(state) {
  const { classes } = state;
  const byId = new Map(classes.map(classroom => [classroom.id, {
    classroom, students: [], assignments: [], quizzes: [],
  }]));
  let enrollmentCount = 0;
  for (const key of ["students", "assignments", "quizzes"]) {
    for (const item of state[key]) {
      const entry = byId.get(item.classId);
      if (!entry) continue;
      entry[key].push(item);
      if (key === "students") enrollmentCount++;
    }
  }
  return {
    classData: id => byId.get(id) ?? emptyClass,
    activeClasses: classes.filter(mayAssign),
    enrollmentCount,
  };
}
