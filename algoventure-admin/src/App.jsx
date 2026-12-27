import { useText } from "./preferences/preferencesContext";
import { lazy, Suspense } from "react";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { AuthProvider } from "./auth/AuthContext";
import { RequireRole, HomeRedirect } from "./auth/RequireRole";
import LoginPage from "./auth/LoginPage";
import { ActionToastProvider } from "./shared/components/ActionToast";
import { adminRoutes } from "./routes/AdminRoutes";

const VerifyEmailPage = lazy(async () => ({ default: (await import("./auth/RegistrationPages")).VerifyEmailPage }));
const ForgotPasswordPage = lazy(() => import("./auth/ForgotPasswordPage"));
const GoogleOnboardingPage = lazy(() => import("./auth/GoogleOnboardingPage"));
const ProfilePage = lazy(() => import("./features/profile/ProfilePage"));
const ProfileLayout = lazy(() => import("./layouts/ProfileLayout"));
const InstructorRoutes = lazy(() => import("./routes/InstructorRoutes"));

function App() {
  const text = useText();
  return (
    <AuthProvider>
      <ActionToastProvider>
        <Router>
          <Suspense
            fallback={
              <p role="status" className="p-8">
                {text("Đang tải giao diện…")}
              </p>
            }
          >
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/verify-email" element={<VerifyEmailPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/google-onboarding" element={<GoogleOnboardingPage />} />
              <Route path="/profile" element={<ProfileLayout />}>
                <Route index element={<ProfilePage />} />
              </Route>
              {adminRoutes}
              <Route element={<RequireRole role="instructor" />}>
                <Route path="/instructor/*" element={<InstructorRoutes />} />
              </Route>
              <Route path="*" element={<HomeRedirect />} />
            </Routes>
          </Suspense>
        </Router>
      </ActionToastProvider>
    </AuthProvider>
  );
}

export default App;
