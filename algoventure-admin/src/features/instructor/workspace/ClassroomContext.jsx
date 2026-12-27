import { useText } from "../../../preferences/preferencesContext";
import { useEffect, useMemo } from "react";
import { ClassroomContext } from "./useClassrooms";
import { buildClassIndex } from "./classIndex";
import { refreshOnFocus } from "./refreshOnFocus";
import { useAuth } from "../../../auth/useAuth";
import { createCurriculum } from "../../../shared/curriculum/curriculumCatalog";
import { useApiDataWithErrorToast } from "../../../shared/hooks/useApiDataWithErrorToast";
import { deliverQuizTemplate } from "../quizzes/quizTemplateService";
import {
  addQuizRecipients,
  closeQuiz,
  deleteAssignmentTemplate,
  deliverAssignment,
  duplicateAssignmentTemplate,
  getInstructorState,
  removeAssignment,
  removeQuiz,
  saveAssignmentTemplate,
  saveClassroom,
} from "./instructorWorkspaceService";


export function ClassroomProvider({ children }) {
  const text = useText();
  const { user } = useAuth();
  const { data, setData, error: stateLoadError, refresh } = useApiDataWithErrorToast(getInstructorState, null);
  const topics = data?.topics;
  const curriculum = useMemo(() => topics && createCurriculum(topics), [topics]);
  const { classes, students, assignments, quizzes } = data ?? {};
  const classIndex = useMemo(() => classes && buildClassIndex({ classes, students, assignments, quizzes }),
    [classes, students, assignments, quizzes]);
  useEffect(() => refreshOnFocus(refresh), [refresh]);
  async function save(collection, saveRecord, values, id) {
    const result = await saveRecord(values, id);
    setData((previous) => {
      const records = previous[collection];
      const recordId = id ?? result.id;
      const index = records.findIndex(item => item.id === recordId);
      const next = records.slice();
      next[index < 0 ? next.length : index] = result;
      return { ...previous, [collection]: next };
    });
    if (collection === "quizzes" && result.status === "Published") await refresh();
    return result;
  }
  async function markQuizClosed(id) {
    await closeQuiz(id);
    setData((previous) => ({
      ...previous,
      quizzes: previous.quizzes.map((quiz) => quiz.id === id ? { ...quiz, status: "Closed" } : quiz),
    }));
    await refresh();
  }
  async function remove(collection, deleteRecord, id, classWork = false) {
    await deleteRecord(id);
    const archivedAt = new Date().toISOString();
    setData((previous) => ({
      ...previous,
      [collection]: previous[collection].flatMap((item) => {
        if (item.id !== id) return [item];
        return classWork && item.status !== "Draft" ? [{ ...item, archivedAt }] : [];
      }),
    }));
    if (classWork) await refresh();
  }
  async function deliver(classroomId, values) {
    const assignment = await save("assignments", (body) => deliverAssignment(classroomId, body), values);
    setData((previous) => ({
      ...previous,
      assignmentTemplates: previous.assignmentTemplates.map((template) =>
        template.id === values.assignmentTemplateId ? { ...template, locked: true } : template),
    }));
    await refresh();
    return assignment;
  }
  const retry = stateLoadError && (
    <div role="alert" className="mb-6 flex flex-wrap items-center gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
      <span>{text(stateLoadError)}</span>
      <button className="btn-secondary" type="button" onClick={refresh}>{text("Thử lại")}</button>
    </div>
  );
  if (!data) return <div className="p-8">{retry || <p role="status">{text("Đang tải dữ liệu lớp học…")}</p>}</div>;
  return (
    <ClassroomContext.Provider
      value={{
        ...data,
        ...classIndex,
        ...curriculum,
        lessonName: (id) => text(curriculum.lessonName(id)),
        instructor: user,
        refresh,
        saveClass: (v, id) => save("classes", saveClassroom, v, id),
        saveAssignmentTemplate: (v, id) => save("assignmentTemplates", saveAssignmentTemplate, v, id),
        duplicateAssignmentTemplate: (id) => save("assignmentTemplates", duplicateAssignmentTemplate, id),
        removeAssignmentTemplate: (id) => remove("assignmentTemplates", deleteAssignmentTemplate, id),
        removeAssignment: (id) => remove("assignments", removeAssignment, id, true),
        removeQuiz: (id) => remove("quizzes", removeQuiz, id, true),
        deliverAssignment: deliver,
        deliverQuizTemplate: (classId, values) =>
          save("quizzes", (body) => deliverQuizTemplate(classId, body), values),
        addQuizRecipients: (classId, quizId, recipients) =>
          save("quizzes", (body) => addQuizRecipients(classId, quizId, body), recipients, quizId),
        markQuizClosed,
      }}
    >
      {retry}
      {children}
    </ClassroomContext.Provider>
  );
}
