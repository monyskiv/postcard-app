import { useAuth } from "../auth/AuthContext";
import { AdminLoginForm } from "../components/AdminLoginForm";
import { AdminDashboard } from "../components/AdminDashboard";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { pageTabTitle } from "../siteTitle";

export function AdminPage() {
  const { token } = useAuth();
  useDocumentTitle(pageTabTitle("Admin"));

  return <div className="admin-page">{token ? <AdminDashboard token={token} /> : <AdminLoginForm />}</div>;
}
