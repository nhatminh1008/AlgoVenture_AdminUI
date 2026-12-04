import { useText } from "../preferences/preferencesContext";
import { Routes, Route, Navigate, Link, useLocation, useParams } from "react-router-dom";
import InstructorLayout from "../layouts/InstructorLayout";
import InstructorWorkspace from "../features/instructor/workspace/InstructorWorkspace";
import ChallengeSetsPage from "../features/instructor/assignments/ChallengeSetsPage";
import AssignChallengePage from "../features/instructor/assignments/AssignChallengePage";
import StudentProgressPage from "../features/instructor/reports/StudentProgressPage";
import ProgressResultPage from "../features/instructor/reports/ProgressResultPage";
import StudentProgressDetailPage, { StudentAssignmentPage } from "../features/instructor/reports/StudentProgressDetailPage";
import StudentQuizHistoryPage from "../features/instructor/reports/StudentQuizHistoryPage";
import StudentPracticeHistoryPage from "../features/instructor/reports/StudentPracticeHistoryPage";
import { studentAssignmentPath } from "../features/instructor/reports/progressService";
import { instructorActivePath, instructorDestination } from "../features/instructor/workspace/useInstructorNavigation";
import ResultsExportPage from "../features/instructor/reports/ResultsExportPage";
import InstructorClassroomsPage from "../features/instructor/classrooms/InstructorClassroomsPage";
import ClassroomFormPage from "../features/instructor/classrooms/ClassroomFormPage";
import ClassroomDetailPage from "../features/instructor/classrooms/ClassroomDetailPage";
import InstructorQuizzesPage from "../features/instructor/quizzes/InstructorQuizzesPage";
import QuizEditorPage from "../features/instructor/quizzes/QuizEditorPage";
import QuizDetailPage from "../features/instructor/quizzes/QuizDetailPage";
import QuizTemplateDeliveryPage from "../features/instructor/quizzes/QuizTemplateDeliveryPage";

function InstructorRoutes() {
  const text = useText();
  return (
    <Routes>
      <Route path="analytics" element={<LegacyAnalyticsRedirect />} />
      <Route path="settings" element={<Navigate to="/instructor/classes" replace />} />
      <Route element={<InstructorLayout />}>
        <Route element={<InstructorWorkspace />}>
          <Route
            index
            element={<Navigate to="/instructor/classes" replace />}
          />
          <Route path="classes" element={<InstructorClassroomsPage />} />
          <Route path="classes/new" element={<ClassroomFormPage key="new" />} />
          <Route path="classes/:classId" element={<ClassroomDetailPage />} />
          <Route path="classes/:classId/students/:enrollmentId" element={<StudentProgressDetailPage />} />
          <Route path="classes/:classId/students/:enrollmentId/assignments/:assignmentId" element={<StudentAssignmentPage />} />
          <Route path="classes/:classId/students/:enrollmentId/assignments/:assignmentId/lessons/:lessonId/attempts"
            element={<StudentPracticeHistoryPage />} />
          <Route path="classes/:classId/students/:enrollmentId/assignments/:assignmentId/lessons/:lessonId/*"
            element={<LegacyPracticeRedirect />} />
          <Route path="classes/:classId/students/:enrollmentId/quizzes/:quizId" element={<StudentQuizHistoryPage />} />
          <Route path="classes/:classId/edit" element={<ClassroomFormPage />} />
          <Route path="classes/:classId/assign" element={<AssignChallengePage />} />
          <Route path="classes/:classId/quizzes/new" element={<QuizEditorPage />} />
          <Route
            path="classes/:classId/quizzes/:quizId"
            element={<QuizDetailPage />}
          />
          <Route
            path="classes/:classId/quizzes/:quizId/edit"
            element={<QuizEditorPage />}
          />
          <Route path="challenges" element={<ChallengeSetsPage />} />
          <Route path="challenges/new" element={<ChallengeSetsPage />} />
          <Route path="quizzes" element={<InstructorQuizzesPage />} />
          <Route path="quizzes/new" element={<QuizEditorPage />} />
          <Route path="quizzes/:templateId/edit" element={<QuizEditorPage />} />
          <Route path="quizzes/:templateId/assign" element={<QuizTemplateDeliveryPage />} />
          <Route path="progress" element={<StudentProgressPage />} />
          <Route path="progress/classes/:classId/assignments/:workId" element={<ProgressResultPage kind="assignments" />} />
          <Route path="progress/classes/:classId/quizzes/:workId" element={<ProgressResultPage kind="quizzes" />} />
          <Route path="export" element={<ResultsExportPage />} />
        </Route>
        <Route
          path="*"
          element={<div className="panel p-8">
            <h1 className="text-xl font-bold">{text("Trang không tồn tại", "Page not found")}</h1>
            <Link className="btn-secondary mt-4" to="/instructor/classes">{text("Về lớp của tôi")}</Link>
          </div>}
        />
      </Route>
    </Routes>
  );
}

function LegacyPracticeRedirect() {
  const { classId, enrollmentId, assignmentId } = useParams();
  const { pathname, search } = useLocation();
  const assignment = studentAssignmentPath(classId, enrollmentId, assignmentId);
  return <Navigate to={instructorDestination(assignment, instructorActivePath(pathname, search))} replace />;
}

function LegacyAnalyticsRedirect() {
  const { search } = useLocation();
  return <Navigate to={{ pathname: "/instructor/progress", search }} replace />;
}

export default InstructorRoutes;
