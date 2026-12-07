import { Toast } from "../components/Toast";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "../api";
import type { AuditEntry, User } from "../types";
import { formatDate } from "../utils/files";
import { Icon } from "../components/Icon";
export function AdminPage() {
  const [tab, setTab] = useState<"users" | "audit">("users");
  const [users, setUsers] = useState<User[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [action, setAction] = useState("all");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<User["role"]>("USER");
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [directory, entries] = await Promise.all([api<User[]>("/users"), api<AuditEntry[]>("/admin/audit")]);
      setUsers(directory);
      setAudit(entries);
    }
    catch (cause) {
      setError((cause as Error).message);
    }
    finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  async function createUser(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api("/admin/users", { method: "POST", body: JSON.stringify({ email: email.trim(), password, role }) });
      setNotice(`Account created for ${email}.`);
      setCreating(false);
      setEmail("");
      setPassword("");
      setRole("USER");
      await refresh();
    }
    catch (cause) {
      setError((cause as Error).message);
    }
    finally {
      setBusy(false);
    }
  }
  const normalized = query.trim().toLowerCase();
  const filteredUsers = users.filter(user => `${user.email} ${user.role}`.toLowerCase().includes(normalized));
  const filteredAudit = audit.filter(entry => (action === "all" || entry.action === action) && `${entry.actor?.email ?? ""} ${entry.action} ${entry.entityType} ${entry.entityId ?? ""}`.toLowerCase().includes(normalized));
  function exportAudit() {
    const blob = new Blob([JSON.stringify(filteredAudit, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "cloudsync-logbook.json";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (<div className="page-stack admin-page">


    <div className="page-heading">

      <div>

        <span className="eyebrow">ADMINISTRATION</span>

        <h1>Admin panel</h1>

        <p>Manage workspace accounts and review recorded system events.</p>

      </div>

      <button className="button secondary" disabled={loading} onClick={() => void refresh()}><Icon name="refresh" size={17} /> Refresh</button>

    </div>


    <div className="admin-stats">

      {[{ label: "Total accounts", value: users.length, icon: "users" }, { label: "Administrators", value: users.filter(user => user.role === "ADMIN").length, icon: "shield" }, { label: "Recent audit entries", value: audit.length, icon: "clock" }].map(stat => <article className="panel stat-card" key={stat.label}>

        <span className="stat-icon">

          <Icon name={stat.icon} />

        </span>

        <span className="muted">

          {stat.label}

        </span>

        <strong>

          {loading ? "…" : stat.value}

        </strong>

      </article>)}

    </div>


    {error && <Toast kind="error" message={error} onDismiss={() => setError("")} />}

    {notice && <Toast kind="success" message={notice} onDismiss={() => setNotice("")} />}


    <section className="panel admin-panel">

      <div className="browser-toolbar">

        <div className="scope-tabs">

          <button className={tab === "users" ? "selected" : ""} onClick={() => { setTab("users"); setQuery(""); }}>Users</button>

          <button className={tab === "audit" ? "selected" : ""} onClick={() => { setTab("audit"); setQuery(""); }}>LogBook</button>

        </div>

        <div className="filter-row">

          <label className="search-box">

            <Icon name="search" size={18} />

            <input aria-label={tab === "users" ? "Search users" : "Search events"} placeholder={tab === "users" ? "Search users…" : "Search events…"} value={query} onChange={event => setQuery(event.target.value)} />

          </label>

          {tab === "users" ? <button className="button primary" onClick={() => setCreating(value => !value)}><Icon name="plus" size={18} /> Create user</button> : <>

            <select aria-label="Filter action" value={action} onChange={event => setAction(event.target.value)}>

              <option value="all">All actions</option>

              {[...new Set(audit.map(entry => entry.action))].sort().map(value => <option key={value}>

                {value}

              </option>)}

            </select>

            <button className="button secondary" onClick={exportAudit}><Icon name="download" size={17} /> Export JSON</button>

          </>}

        </div>

      </div>


      {tab === "users" && creating && <form className="create-user-form" onSubmit={createUser}>

        <h3>Create an account</h3>

        <div className="form-grid">

          <label>Email<input type="email" required value={email} onChange={event => setEmail(event.target.value)} /></label>

          <label>Password<input type="password" autoComplete="new-password" required minLength={12} value={password} onChange={event => setPassword(event.target.value)} placeholder="At least 12 characters" /></label>

          <label>Role<select value={role} onChange={event => setRole(event.target.value as User["role"])}>

            <option value="USER">Member</option>

            <option value="ADMIN">Administrator</option>

          </select></label>

        </div>

        <div className="heading-actions">

          <button className="button primary" disabled={busy}>

            {busy ? "Creating…" : "Create account"}

          </button>

          <button type="button" className="button secondary" onClick={() => { setCreating(false); setPassword(""); }}>Cancel</button>

        </div>

      </form>}


      {loading ? <div className="empty">Loading…</div> : tab === "users" ? <div className="table-wrap">

        <table>

          <thead>

            <tr>

              <th>Email</th>

              <th>Role</th>

              <th>Account ID</th>

            </tr>

          </thead>

          <tbody>

            {filteredUsers.map(user => <tr key={user.id}>

              <td>

                <div className="user-cell">

                  <span className="avatar">

                    {user.email.slice(0, 2).toUpperCase()}

                  </span>

                  <strong>

                    {user.email}

                  </strong>

                </div>

              </td>

              <td>

                <span className={`chip ${user.role === "ADMIN" ? "allowed" : ""}`}>

                  {user.role}

                </span>

              </td>

              <td className="muted mono">

                {user.id}

              </td>

            </tr>)}

          </tbody>

        </table>

        {!filteredUsers.length && <div className="empty compact">No matching users.</div>}

      </div> : <>

        <div className="audit-caption">Latest 250 recorded events maximum. A download URL event records link issuance, not completed downloads.</div>

        <div className="table-wrap">

          <table>

            <thead>

              <tr>

                <th>Time</th>

                <th>Actor</th>

                <th>Action</th>

                <th>Entity</th>

                <th>Details</th>

              </tr>

            </thead>

            <tbody>

              {filteredAudit.map(entry => <AuditRow key={entry.id} entry={entry} expanded={expanded === entry.id} toggle={() => setExpanded(expanded === entry.id ? null : entry.id)} />)}

            </tbody>

          </table>

          {!filteredAudit.length && <div className="empty compact">No matching events.</div>}

        </div>

      </>}

    </section>

  </div>);
}
function AuditRow({ entry, expanded, toggle }: {
  entry: AuditEntry;
  expanded: boolean;
  toggle: () => void;
}) {
  return <>

    <tr>

      <td>

        {formatDate(entry.createdAt)}

      </td>

      <td>

        {entry.actor?.email ?? "System"}

      </td>

      <td>

        <span className="chip">

          {entry.action.replaceAll("_", " ")}

        </span>

      </td>

      <td>

        {entry.entityType}

      </td>

      <td>

        <button className="text-button" aria-expanded={expanded} onClick={toggle}>

          {expanded ? "Hide" : "View"}

        </button>

      </td>

    </tr>

    {expanded && <tr>

      <td colSpan={5}>

        <pre className="audit-details">

          {JSON.stringify({ entityId: entry.entityId, details: entry.details }, null, 2)}

        </pre>

      </td>

    </tr>}

  </>;
}
