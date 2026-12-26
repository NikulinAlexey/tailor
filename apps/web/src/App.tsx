import { useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { Layout } from './components/Layout';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import { DashboardPage } from './pages/DashboardPage';
import { ProjectWizardPage } from './pages/wizard/ProjectWizardPage';
import { useAuth } from './store/auth';

function BootScreen() {
  return (
    <div className="boot-screen">
      <span className="spinner spinner--lg" aria-label="Загрузка" />
    </div>
  );
}

/** Пропускает только авторизованных пользователей; иначе — на страницу входа. */
function ProtectedRoute() {
  const user = useAuth((s) => s.user);
  const initialized = useAuth((s) => s.initialized);
  const location = useLocation();

  if (!initialized) return <BootScreen />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

/** Страницы входа/регистрации: ждём проверки сессии, чтобы не мигать формой. */
function GuestOnly({ children }: { children: ReactNode }) {
  const initialized = useAuth((s) => s.initialized);
  if (!initialized) return <BootScreen />;
  return <>{children}</>;
}

function AppRoutes() {
  const init = useAuth((s) => s.init);

  useEffect(() => {
    void init();
  }, [init]);

  return (
    <Routes>
      <Route
        path="/login"
        element={
          <GuestOnly>
            <LoginPage />
          </GuestOnly>
        }
      />
      <Route
        path="/register"
        element={
          <GuestOnly>
            <RegisterPage />
          </GuestOnly>
        }
      />
      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/projects/:id" element={<ProjectWizardPage />} />
          <Route path="/projects/:id/:step" element={<ProjectWizardPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
