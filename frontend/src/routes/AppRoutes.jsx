import {
  BrowserRouter,
  Routes,
  Route,
  Navigate
} from "react-router-dom";

import ProtectedRoute from "./ProtectedRoute";
import { useAuth } from "../context/useAuth";

import Login from "../pages/Login";
import AdminDashboard from "../pages/admin/Dashboard";
import ManageNotices from "../pages/admin/ManageNotices";
import EmployeeDashboard from "../pages/employee/Dashboard";

// Logged-in user → own dashboard, otherwise → login
function HomeRedirect() {
  const { user } = useAuth();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <Navigate
      to={
        user.role === "admin"
          ? "/admin/dashboard"
          : "/employee/dashboard"
      }
      replace
    />
  );
}

function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>

        <Route path="/" element={<HomeRedirect />} />

        <Route path="/login" element={<Login />} />

        <Route element={<ProtectedRoute allowedRole="admin" />}>
          <Route
            path="/admin/dashboard"
            element={<AdminDashboard />}
          />
          <Route
            path="/admin/notices"
            element={<ManageNotices />}
          />
        </Route>

        <Route element={<ProtectedRoute allowedRole="employee" />}>
          <Route
            path="/employee/dashboard"
            element={<EmployeeDashboard />}
          />
        </Route>

        {/* Pages not built yet → back to own dashboard (not login) */}
        <Route path="*" element={<HomeRedirect />} />

      </Routes>
    </BrowserRouter>
  );
}

export default AppRoutes;