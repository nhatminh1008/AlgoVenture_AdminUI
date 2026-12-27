import { useText } from "../../../preferences/preferencesContext";
import { useEffect, useMemo } from "react";
import { ClassroomContext } from "./useClassrooms";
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
  useEffect(() => refreshOnFocus(refresh), [refresh]);
  async function save(collection, saveRecord, values, id) {
    const result = await saveRecord(values, id);
    setData((previous) => {
      const records = previous[collection];
      const recordId = id ?? result.id;
      const exists = records.some((item) => item.id === recordId);
      return {
        ...previous,
        [collection]: exists
          ? records.map((item) => (item.id === recordId ? result : item))
          : [...records, result],
      };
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
  if (!data)
    return (
      <div className="p-8">
        {stateLoadError ? (
          <p role="alert">
            {text(stateLoadError)}{" "}
            <button className="btn-secondary" onClick={refresh}>
              {text("Thử lại")}
            </button>
          </p>
        ) : (
          <p role="status">{text("Đang tải dữ liệu lớp học…")}</p>
        )}
      </div>
    );
  return (
    <ClassroomContext.Provider
      value={{
        ...data,
        ...curriculum,
        lessonName: (id) => text(curriculum.lessonName(id)),
        instructor: user,
        stateLoadError,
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
      {children}
    </ClassroomContext.Provider>
  );
}
