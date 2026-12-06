import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { api, getAccessToken, setAccessToken } from "./api";

type User = { id: string; email: string; role: "ADMIN" | "USER" };
type PermissionSet = { canRead: boolean; canWrite: boolean; canUpdate: boolean };
type Version = {
  id: string;
  version: number;
  mimeType: string;
  size: number;
  createdAt: string;
  completedAt: string | null;
  createdBy: { email: string };
};
type CloudFile = {
  id: string;
  name: string;
  currentVersion: number;
  createdAt: string;
  updatedAt: string;
  owner: { id: string; email: string };
  latestVersion: Version | null;
  permissions: PermissionSet;
};
type UploadIntent = {
  fileId: string;
  versionId: string;
  version: number;
  uploadUrl: string;
  expiresIn: number;
  uploadFields: Record<string, string>;
};
type AuditEntry = {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  createdAt: string;
  actor: { email: string } | null;
  details: unknown;
};

const cachedUser = localStorage.getItem("cloudsync_user");

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

function App() {
  const [user, setUser] = useState<User | null>(cachedUser ? JSON.parse(cachedUser) as User : null);
  const [email, setEmail] = useState("admin@gmail.com");
  const [password, setPassword] = useState("");
  const [files, setFiles] = useState<CloudFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [expandedFile, setExpandedFile] = useState<string | null>(null);
  const [versions, setVersions] = useState<Record<string, Version[]>>({});
  const [audit, setAudit] = useState<AuditEntry[] | null>(null);
  const [shareFile, setShareFile] = useState<string | null>(null);
  const [directoryUsers, setDirectoryUsers] = useState<User[]>([]);
  const [shareTarget, setShareTarget] = useState("");
  const [sharePermissions, setSharePermissions] = useState<PermissionSet>({ canRead: true, canWrite: false, canUpdate: false });
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("");
  const newFileInput = useRef<HTMLInputElement>(null);
  const updateInputs = useRef<Record<string, HTMLInputElement | null>>({});

  const loadFiles = useCallback(async () => {
    const data = await api<CloudFile[]>("/files");
    setFiles(data);
  }, []);

  useEffect(() => {
    const onUnauthorized = () => {
      setUser(null);
      setFiles([]);
    };
    window.addEventListener("cloudsync:unauthorized", onUnauthorized);
    return () => window.removeEventListener("cloudsync:unauthorized", onUnauthorized);
  }, []);

  useEffect(() => {
    if (user && getAccessToken()) {
      loadFiles().catch((cause: Error) => setError(cause.message));
    }
  }, [user, loadFiles]);

  const sortedFiles = useMemo(() => files.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [files]);

  async function login(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await api<{ accessToken: string; user: User }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password })
      });
      setAccessToken(result.accessToken);
      localStorage.setItem("cloudsync_user", JSON.stringify(result.user));
      setUser(result.user);
      setPassword("");
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    setBusy(true);
    try {
      await api("/auth/logout", { method: "POST" });
    } catch {
      setNotice("The local session was cleared");
    } finally {
      setAccessToken(null);
      localStorage.removeItem("cloudsync_user");
      setUser(null);
      setFiles([]);
      setVersions({});
      setAudit(null);
      setBusy(false);
    }
  }

  async function uploadFile(file: File, existingFile?: CloudFile) {
    setBusy(true);
    setError("");
    setNotice("");
    let intent: UploadIntent | null = null;
    let targetFileId: string | undefined = existingFile?.id;
    try {
      let fileId = existingFile?.id;
      if (!fileId) {
        const created = await api<{ id: string }>("/files", {
          method: "POST",
          body: JSON.stringify({ name: file.name })
        });
        fileId = created.id;
      }
      targetFileId = fileId;

      intent = await api<UploadIntent>(`/files/${fileId}/versions`, {
        method: "POST",
        body: JSON.stringify({ mimeType: file.type || "application/octet-stream", size: file.size })
      });
      const uploadForm = new FormData();
      for (const [key, value] of Object.entries(intent.uploadFields)) {
        uploadForm.append(key, value);
      }
      uploadForm.append("file", file);
      const uploadResponse = await fetch(intent.uploadUrl, {
        method: "POST",
        body: uploadForm
      });
      if (!uploadResponse.ok) {
        throw new Error(`S3 upload failed with status ${uploadResponse.status}`);
      }
      await api(`/files/${fileId}/versions/${intent.version}/complete`, { method: "POST" });
      setNotice(`${file.name} uploaded as version ${intent.version}`);
      await loadFiles();
      if (expandedFile === fileId) {
        await loadVersions(fileId);
      }
    } catch (cause) {
      if (intent && targetFileId) {
        await api(`/files/${targetFileId}/versions/${intent.version}/fail`, { method: "POST" }).catch(() => undefined);
      }
      setError((cause as Error).message);
      await loadFiles().catch(() => undefined);
    } finally {
      setBusy(false);
      if (newFileInput.current) newFileInput.current.value = "";
    }
  }

  async function loadVersions(fileId: string) {
    try {
      const data = await api<Version[]>(`/files/${fileId}/versions`);
      setVersions((current) => ({ ...current, [fileId]: data }));
    } catch (cause) {
      setError((cause as Error).message);
    }
  }

  async function toggleVersions(fileId: string) {
    if (expandedFile === fileId) {
      setExpandedFile(null);
      return;
    }
    setExpandedFile(fileId);
    await loadVersions(fileId);
  }

  async function downloadVersion(fileId: string, version: number) {
    setError("");
    try {
      const result = await api<{ downloadUrl: string }>(`/files/${fileId}/versions/${version}/download`);
      window.location.assign(result.downloadUrl);
    } catch (cause) {
      setError((cause as Error).message);
    }
  }

  async function openSharing(fileId: string) {
    if (!user) return;
    const currentUserId = user.id;
    setError("");
    try {
      const users = await api<User[]>("/users");
      setDirectoryUsers(users.filter((item) => item.id !== currentUserId));
      setShareTarget("");
      setSharePermissions({ canRead: true, canWrite: false, canUpdate: false });
      setShareFile((current) => current === fileId ? null : fileId);
    } catch (cause) {
      setError((cause as Error).message);
    }
  }

  async function saveSharing(fileId: string) {
    if (!shareTarget) {
      setError("Choose a user first");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api(`/files/${fileId}/permissions/${shareTarget}`, {
        method: "PUT",
        body: JSON.stringify(sharePermissions)
      });
      setNotice("File permissions updated");
      setShareFile(null);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function createUser(event: FormEvent) {
    event.preventDefault();
    if (!user) return;
    const currentUserId = user.id;
    setBusy(true);
    setError("");
    try {
      await api<User>("/admin/users", {
        method: "POST",
        body: JSON.stringify({ email: newUserEmail, password: newUserPassword, role: "USER" })
      });
      setNotice(`Account created for ${newUserEmail}`);
      setNewUserEmail("");
      setNewUserPassword("");
      const users = await api<User[]>("/users");
      setDirectoryUsers(users.filter((item) => item.id !== currentUserId));
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function loadAudit() {
    setError("");
    try {
      const entries = await api<AuditEntry[]>("/admin/audit");
      setAudit(entries);
    } catch (cause) {
      setError((cause as Error).message);
    }
  }

  function selectNewFile() {
    newFileInput.current?.click();
  }

  function selectUpdate(file: CloudFile) {
    updateInputs.current[file.id]?.click();
  }

  if (!user || !getAccessToken()) {
    return (
      <main className="login-shell">
        <section className="login-card">
          <div className="brand-mark">CS</div>
          <p className="eyebrow">PRIVATE FILE SPACE</p>
          <h1>CloudSync</h1>
          <p className="muted">Secure documents and media, synchronized across your clients.</p>
          <form onSubmit={login} className="login-form">
            <label>Email address<input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
            <label>Password<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={8} /></label>
            {error && <div className="alert error">{error}</div>}
            <button className="primary full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
          </form>
          <p className="login-foot">HTTPS API · Private S3 storage · Version history</p>
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-lockup"><div className="brand-mark small">CS</div><div><strong>CloudSync</strong><span>Secure file workspace</span></div></div>
        <div className="account"><div><strong>{user.email}</strong><span>{user.role}</span></div><button className="quiet" onClick={logout} disabled={busy}>Sign out</button></div>
      </header>

      <section className="hero">
        <div><p className="eyebrow">YOUR PRIVATE CLOUD</p><h1>Files, in sync.</h1><p className="muted">One secure library for your documents, photos, and media.</p></div>
        <div className="hero-actions"><button className="primary" onClick={selectNewFile} disabled={busy}>＋ Upload file</button><input ref={newFileInput} type="file" hidden onChange={(event) => event.target.files?.[0] && uploadFile(event.target.files[0])} /></div>
      </section>

      {error && <div className="alert error">{error}</div>}
      {notice && <div className="alert success">{notice}</div>}

      <section className="toolbar"><div><h2>File library</h2><span className="count">{files.length} items</span></div><button className="quiet" onClick={() => loadFiles().catch((cause: Error) => setError(cause.message))} disabled={busy}>↻ Refresh</button></section>

      {sortedFiles.length === 0 ? (
        <section className="empty-state"><div className="empty-icon">↑</div><h3>Your library is empty</h3><p>Upload a document or photo to create your first versioned file.</p><button className="secondary" onClick={selectNewFile} disabled={busy}>Choose a file</button></section>
      ) : (
        <section className="file-list">
          {sortedFiles.map((file) => (
            <article className="file-card" key={file.id}>
              <div className="file-main">
                <div className="file-icon">{file.latestVersion?.mimeType.startsWith("image/") ? "▧" : "▤"}</div>
                <div className="file-info"><strong>{file.name}</strong><span>{file.latestVersion ? `${formatBytes(file.latestVersion.size)} · ${file.latestVersion.mimeType}` : "Upload pending"}</span><small>Owner: {file.owner.email} · {file.latestVersion ? `Version ${file.latestVersion.version}` : "No completed version"}</small></div>
                <div className="file-actions">
                  {(file.latestVersion ? file.permissions.canUpdate : file.permissions.canWrite) && <><button className="secondary compact" onClick={() => selectUpdate(file)} disabled={busy}>{file.latestVersion ? "New version" : "Upload content"}</button><input ref={(element) => { updateInputs.current[file.id] = element; }} type="file" hidden onChange={(event) => event.target.files?.[0] && uploadFile(event.target.files[0], file)} /></>}
                  {file.latestVersion && file.permissions.canRead && <button className="icon-button" title="Download latest version" onClick={() => downloadVersion(file.id, file.latestVersion!.version)}>↓</button>}
                  {file.permissions.canRead && <button className="quiet compact" onClick={() => toggleVersions(file.id)}>{expandedFile === file.id ? "Hide history" : "History"}</button>}
                  {(file.owner.id === user.id || user.role === "ADMIN") && <button className="quiet compact" onClick={() => openSharing(file.id)}>Share</button>}
                </div>
              </div>
              {shareFile === file.id && (
                <div className="version-panel share-panel">
                  <div className="version-heading"><strong>Share file access</strong><span>Permissions apply to every version</span></div>
                  <div className="share-controls">
                    <select value={shareTarget} onChange={(event) => setShareTarget(event.target.value)}>
                      <option value="">Choose a user</option>
                      {directoryUsers.map((item) => <option value={item.id} key={item.id}>{item.email}</option>)}
                    </select>
                    <label><input type="checkbox" checked={sharePermissions.canRead} onChange={(event) => setSharePermissions((current) => ({ ...current, canRead: event.target.checked }))} /> Read</label>
                    <label><input type="checkbox" checked={sharePermissions.canWrite} onChange={(event) => setSharePermissions((current) => ({ ...current, canWrite: event.target.checked }))} /> Write</label>
                    <label><input type="checkbox" checked={sharePermissions.canUpdate} onChange={(event) => setSharePermissions((current) => ({ ...current, canUpdate: event.target.checked }))} /> Update</label>
                    <button className="secondary compact" onClick={() => saveSharing(file.id)} disabled={busy || !shareTarget}>Save access</button>
                  </div>
                </div>
              )}
              {expandedFile === file.id && (
                <div className="version-panel">
                  <div className="version-heading"><strong>Version history</strong><span>Immutable file versions</span></div>
                  {(versions[file.id] ?? []).length === 0 ? <p className="muted">No completed versions available.</p> : (versions[file.id] ?? []).map((version) => (
                    <div className="version-row" key={version.id}><div><strong>Version {version.version}</strong><span>{formatBytes(version.size)} · {new Date(version.createdAt).toLocaleString()} · {version.createdBy.email}</span></div><button className="quiet compact" onClick={() => downloadVersion(file.id, version.version)}>Download</button></div>
                  ))}
                </div>
              )}
            </article>
          ))}
        </section>
      )}

      {user.role === "ADMIN" && <section className="admin-section">
        <div className="toolbar"><div><h2>Administration</h2><span className="count">User provisioning and audit</span></div><button className="secondary compact" onClick={loadAudit}>View LogBook</button></div>
        <form className="user-create" onSubmit={createUser}><input type="email" placeholder="New user email" value={newUserEmail} onChange={(event) => setNewUserEmail(event.target.value)} required /><input type="password" placeholder="Temporary password (12+ characters)" value={newUserPassword} onChange={(event) => setNewUserPassword(event.target.value)} minLength={12} required /><button className="secondary compact" disabled={busy}>Create user</button></form>
        {audit && <div className="audit-list">{audit.map((entry) => <div className="audit-row" key={entry.id}><span className="audit-action">{entry.action}</span><span>{entry.actor?.email ?? "System"}</span><span>{entry.entityType}</span><time>{new Date(entry.createdAt).toLocaleString()}</time></div>)}</div>}
      </section>}

      <footer className="footer"><span>CloudSync MVP</span><span>Direct HTTPS transfer · Access-controlled versions · Audit LogBook</span></footer>
    </main>
  );
}

export default App;
