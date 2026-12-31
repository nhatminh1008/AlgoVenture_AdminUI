import { useMemo } from "react";
import { useText } from "../../../preferences/preferencesContext";
import { useInstructorParams } from "../workspace/useInstructorParams";
import { useClassrooms } from "../workspace/useClassrooms";
import { classroomLabels } from "./classroomLabels";

export function useClassroomScope(snapshot) {
  const text = useText();
  const controls = useInstructorParams();
  const workspace = useClassrooms();
  const state = snapshot ?? workspace;
  const selected = controls.params.get("classId") ?? "";
  const { classroom, students, assignments, quizzes } = selected ? state.classData(selected) : state;
  const labels = useMemo(() => classroomLabels(state.classes, text), [state.classes, text]);
  return {
    classes: state.classes, labels, classroom, rows: students, assignments, quizzes, selected, controls,
    invalid: Boolean(selected && !classroom),
    select: (value) => controls.set("classId", value, true),
  };
}
