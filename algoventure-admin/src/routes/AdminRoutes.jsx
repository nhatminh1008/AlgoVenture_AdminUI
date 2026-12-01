import { lazy } from "react";
import { Route } from "react-router-dom";
import { RequireRole } from "../auth/RequireRole";
import AdminLayout from "../layouts/AdminLayout";

const pages = {
  AdminDashboardPage: lazy(() => import("../features/admin/dashboard/AdminDashboardPage")),
  UserManagementPage: lazy(() => import("../features/admin/users/UserManagementPage")),
  LessonLibraryPage: lazy(() => import("../features/admin/lessons/LessonLibraryPage")),
  LessonConfigurationPage: lazy(() => import("../features/admin/lessons/LessonConfigurationPage")),
  LegacyLessonConfiguration: lazy(() => import("../features/admin/lessons/LessonConfigurationPage").then((module) => ({
    default: module.LegacyLessonConfiguration,
  }))),
  SystemAnalyticsPage: lazy(() => import("../features/admin/analytics/SystemAnalyticsPage")),
  InteractionLogsPage: lazy(() => import("../features/admin/interaction-logs/InteractionLogsPage")),
  FeatureFlagsPage: lazy(() => import("../features/admin/feature-flags/FeatureFlagsPage")),
  PlatformSettingsPage: lazy(() => import("../features/admin/settings/PlatformSettingsPage")),
  AdminClassroomsPage: lazy(() => import("../features/admin/classrooms/AdminClassroomsPage")),
  AchievementRulesPage: lazy(() => import("../features/admin/achievements/AchievementRulesPage")),
};

export const adminRoutes = (
  <Route element={<RequireRole role="admin" />}>
    <Route path="/admin" element={<AdminLayout />}>
      <Route index element={<pages.AdminDashboardPage />} />
      <Route path="users" element={<pages.UserManagementPage />} />
      <Route path="classes" element={<pages.AdminClassroomsPage />} />
      <Route path="content" element={<pages.LessonLibraryPage />} />
      <Route path="content/:lessonId/configuration" element={<pages.LessonConfigurationPage />} />
      <Route path="levels" element={<pages.LegacyLessonConfiguration />} />
      <Route path="achievements" element={<pages.AchievementRulesPage />} />
      <Route path="analytics" element={<pages.SystemAnalyticsPage />} />
      <Route path="interaction-logs" element={<pages.InteractionLogsPage />} />
      <Route path="features" element={<pages.FeatureFlagsPage />} />
      <Route path="settings" element={<pages.PlatformSettingsPage />} />
    </Route>
  </Route>
);
