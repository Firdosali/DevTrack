import {
  createBrowserRouter,
  Navigate,
  RouterProvider,
} from "react-router-dom";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import { LoadingState } from "../components/ui/LoadingState";
import { Surface } from "../components/ui/Surface";
import { useAuth } from "../contexts/use-auth";
import App from "../App";
import CreateProject from "../pages/CreateProject";
import LoginPage from "../pages/Login";
import ProjectsList from "../pages/ProjectsList";
import ProjectDetail from "../pages/ProjectDetail";
import IssueList from "../pages/IssueList";
import IssueCreate from "../pages/IssueCreate";
import IssueDetail from "../pages/IssueDetail";
import IssueEdit from "../pages/IssueEdit";
import Profile from "../pages/Profile";
import RegisterPage from "../pages/Register";

function RestoreState() {
  const { loading, error, retry } = useAuth();
  if (loading) {
    return <LoadingState label="Restoring your session" />;
  }
  if (error) {
    return (
      <Surface className="auth-restore-error" padding="regular">
        <EmptyState
          title="Session restore failed"
          description={error}
          action={
            <Button onClick={retry} variant="primary" size="large">
              Try again
            </Button>
          }
        />
      </Surface>
    );
  }
  return null;
}

function ProtectedRoute({ element, children }) {
  const restore = <RestoreState />;
  const { loading, isAuthenticated, error } = useAuth();
  if (loading || error) {
    return restore;
  }
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return element ?? children;
}

function GuestRoute({ element }) {
  const restore = <RestoreState />;
  const { loading, isAuthenticated, error } = useAuth();
  if (loading || error) {
    return restore;
  }
  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }
  return element;
}

const router = createBrowserRouter([
  {
    path: "/",
    element: (
      <ProtectedRoute>
        <App />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <ProjectsList /> },
      { path: "profile", element: <Profile /> },
      { path: "projects/create", element: <CreateProject /> },
      { path: "projects/:projectId", element: <ProjectDetail /> },
      { path: "projects/:projectId/issues", element: <IssueList /> },
      { path: "projects/:projectId/issues/create", element: <IssueCreate /> },
      {
        path: "projects/:projectId/issues/:issueId",
        element: <IssueDetail />,
      },
      {
        path: "projects/:projectId/issues/:issueId/edit",
        element: <IssueEdit />,
      },
    ],
  },
  {
    path: "/login",
    element: <GuestRoute element={<LoginPage />} />,
  },
  {
    path: "/register",
    element: <GuestRoute element={<RegisterPage />} />,
  },
]);

export default function AppRouter() {
  return <RouterProvider router={router} />;
}
