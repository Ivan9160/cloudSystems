import { useEffect, useRef, useState } from "react";
import { api, getAccessToken, setAccessToken } from "./api";
import { Layout } from "./components/Layout";
import { Toast } from "./components/Toast";
import { useFiles } from "./hooks/useFiles";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { FilesPage } from "./pages/FilesPage";
import { AdminPage } from "./pages/AdminPage";
import type { Page, User } from "./types";
function readUser(): User | null {
  try {
    const value = localStorage.getItem("cloudsync_user");
    return getAccessToken() && value ? JSON.parse(value) as User : null;
  }
  catch {
    return null;
  }
}
function App() {
  const [user, setUser] = useState<User | null>(readUser);
  useEffect(() => {
    const unauthorized = () => setUser(null);
    window.addEventListener("cloudsync:unauthorized", unauthorized);
    return () => window.removeEventListener("cloudsync:unauthorized", unauthorized);
  }, []);
  async function login(email: string, password: string) {
    const result = await api<{
      accessToken: string;
      user: User;
    }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password })
    });
    setAccessToken(result.accessToken);
    localStorage.setItem("cloudsync_user", JSON.stringify(result.user));
    setUser(result.user);
  }
  async function logout() {
    try {
      await api("/auth/logout", { method: "POST" });
    }
    finally {
      setAccessToken(null);
      localStorage.removeItem("cloudsync_user");
      setUser(null);
    }
  }
  return user ? <Workspace key={user.id} user={user} logout={logout} /> : <LoginPage login={login} />;
}
function readPage(user: User): Page {
  const hash = window.location.hash.slice(1);
  return hash === "files" || (hash === "admin" && user.role === "ADMIN") ? hash : "dashboard";
}
function Workspace({ user, logout }: {
  user: User;
  logout: () => Promise<void>;
}) {
  const [page, setPage] = useState<Page>(() => readPage(user));
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const store = useFiles();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onHashChange = () => setPage(readPage(user));
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [user]);
  function navigate(next: Page) {
    if (next === "admin" && user.role !== "ADMIN")
      return;
    setPage(next);
    window.location.hash = next;
  }
  function openUpload() {
    if (!store.uploading)
      input.current?.click();
  }
  async function signOut() {
    setLoggingOut(true);
    try {
      await logout();
    }
    catch {
      return;
    }
  }
  return (<Layout user={user} page={page} navigate={navigate} logout={signOut} onUpload={openUpload} busy={loggingOut || !!store.uploading} search={search} onSearch={value => {
    setSearch(value);
    setSelectedId(null);
    if (value.trim())
      navigate("files");
  }}>


    <input ref={input} className="visually-hidden" type="file" multiple onChange={event => {
      const files = Array.from(event.target.files ?? []);
      event.target.value = "";
      if (files.length) {
        navigate("files");
        void store.upload(files);
      }
    }} />


    {store.uploading && <Toast kind="progress" message={`Uploading ${store.uploading}`} />}
    {store.error && <Toast kind="error" message={store.error} onDismiss={() => store.setError("")} />}
    {store.notice && <Toast kind="success" message={store.notice} onDismiss={() => store.setNotice("")} />}

    {page === "dashboard" && <DashboardPage user={user} files={store.files} loading={store.loading} openFiles={() => { setSearch(""); setSelectedId(null); navigate("files"); }} openFile={id => { setSearch(""); setSelectedId(id); navigate("files"); }} upload={openUpload} />}


    {page === "files" && <FilesPage user={user} store={store} search={search} selectedId={selectedId} select={setSelectedId} openUpload={openUpload} />}


    {page === "admin" && user.role === "ADMIN" && <AdminPage />}

  </Layout>);
}
export default App;
