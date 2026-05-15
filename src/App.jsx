import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./context/AuthContext";
import AuthPage from "./pages/AuthPage";
import HomePage from "./pages/HomePage";

function ProtectedRoute({ children }) {
  const { currentUser, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!currentUser) return <Navigate to="/login" replace />;
  return children;
}

function PublicOnlyRoute({ children }) {
  const { currentUser, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (currentUser) return <Navigate to="/" replace />;
  return children;
}

function FullScreenLoader() {
  return (
    <div className="flex h-dvh items-center justify-center text-sm text-ink-muted">
      Loading…
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <HomePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/login"
        element={
          <PublicOnlyRoute>
            <AuthPage />
          </PublicOnlyRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
