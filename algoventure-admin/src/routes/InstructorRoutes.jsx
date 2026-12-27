import { lazy } from "react";
import { useText } from "../preferences/preferencesContext";
import { Routes, Route, Navigate, Link, useLocation, useParams } from "react-router-dom";
import InstructorLayout from "../layouts/InstructorLayout";
import InstructorWorkspace from "../features/instructor/workspace/InstructorWorkspace";
import { studentAssignmentPath } from "../features/instructor/reports/progressService";
import { instructorActivePath, instructorDestination } from "../features/instructor/workspace/useInstructorNavigation";
import InstructorClassroomsPage from "../features/instructor/classrooms/InstructorClassroomsPage";

const ClassroomFormPage = lazy(() => import("../features/instructor/classrooms/ClassroomFormPage"));
const ClassroomDetailPage = lazy(() => import("../features/instructor/classrooms/ClassroomDetailPage"));
const ChallengeSetsPage = lazy(() => import("../features/instructor/assignments/ChallengeSetsPage"));
const AssignChallengePage = lazy(() => import("../features/instructor/assignments/AssignChallengePage"));
const InstructorQuizzesPage = lazy(() => import("../features/instructor/quizzes/InstructorQuizzesPage"));
const QuizEditorPage = lazy(() => import("../features/instructor/quizzes/QuizEditorPage"));
const QuizDetailPage = lazy(() => import("../features/instructor/quizzes/QuizDetailPage"));
const QuizTemplateDeliveryPage = lazy(() => import("../features/instructor/quizzes/QuizTemplateDeliveryPage"));
const StudentProgressPage = lazy(() => import("../features/instructor/reports/StudentProgressPage"));
const ProgressResultPage = lazy(() => import("../features/instructor/reports/ProgressResultPage"));
const loadProgressDetail = () => import("../features/instructor/reports/StudentProgressDetailPage");
const StudentProgressDetailPage = lazy(loadProgressDetail);
const StudentAssignmentPage = lazy(async () => ({ default: (await loadProgressDetail()).StudentAssignmentPage }));
const StudentQuizHistoryPage = lazy(() => import("../features/instructor/reports/StudentQuizHistoryPage"));
const StudentPracticeHistoryPage = lazy(() => import("../features/instructor/reports/StudentPracticeHistoryPage"));
const ResultsExportPage = lazy(() => import("../features/instructor/reports/ResultsExportPage"));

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
