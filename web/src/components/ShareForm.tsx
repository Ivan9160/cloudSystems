import { Toast } from "./Toast";
// Shared permission editor for file details and quick sharing.
import { useEffect, useState } from "react";
import { api } from "../api";
import type { CloudFile, PermissionSet, User } from "../types";
import { Icon } from "./Icon";

type Grant = PermissionSet & { userId: string };
const defaults: PermissionSet = { canRead: true, canWrite: false, canUpdate: false };
const rights = [["Read", "canRead"], ["Write", "canWrite"], ["Update", "canUpdate"]] as const;

export function ShareForm({ file, user }: { file: CloudFile; user: User }) {
  const [users, setUsers] = useState<User[]>([]);
  const [grants, setGrants] = useState<Grant[]>([]);
  const [target, setTarget] = useState("");
  const [permissions, setPermissions] = useState<PermissionSet>(defaults);
  const [choosing, setChoosing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([api<User[]>("/users"), api<Grant[]>(`/files/${file.id}/permissions`)])
      .then(([members, access]) => {
        if (!active) return;
        setUsers(members.filter(member => member.id !== file.owner.id && member.id !== user.id && member.role !== "ADMIN"));
        setGrants(access);
      })
      .catch(cause => { if (active) setError((cause as Error).message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [file.id, file.owner.id, user.id]);

  function choose(id: string) {
    const existing = grants.find(grant => grant.userId === id);
    setTarget(id);
    setPermissions(existing ? { canRead: existing.canRead, canWrite: existing.canWrite, canUpdate: existing.canUpdate } : { ...defaults });
    setChoosing(false);
    setNotice("");
    setError("");
  }

  async function save() {
    if (!target || saving) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api(`/files/${file.id}/permissions/${target}`, {
        method: "PUT",
        body: JSON.stringify(permissions)
      });
      setGrants(current => [...current.filter(grant => grant.userId !== target), { userId: target, ...permissions }]);
      setNotice("Access updated.");
    }
    catch (cause) {
      setError((cause as Error).message);
    }
    finally {
      setSaving(false);
    }
  }

  const shared = users.filter(member => grants.some(grant => grant.userId === member.id && rights.some(([, key]) => grant[key])));

  return (
    <div className="share-form">
      {loading ? <p className="muted">Loading users and permissions…</p> : <>
        <div className="share-picker">
          <span className="share-label">User</span>
          <button type="button" className="share-select" aria-expanded={choosing} disabled={saving || !users.length} onClick={() => setChoosing(value => !value)}>
            <span>{users.find(member => member.id === target)?.email ?? "Select a user"}</span>
            <Icon name="chevron" size={15} />
          </button>
          {choosing && <div className="share-options" role="group" aria-label="Available users">
            {users.map(member => <button type="button" key={member.id} className={target === member.id ? "chosen" : ""} onClick={() => choose(member.id)}>
              <span>{member.email}</span>
              {target === member.id && <Icon name="check" size={15} />}
            </button>)}
          </div>}
        </div>
        {!users.length && <p className="muted">No other eligible users. Create a regular user in Administration first.</p>}
        {target && <>
          <div className="share-rights">
            {rights.map(([label, key]) => <label className="check-label" key={key}>
              <input type="checkbox" checked={permissions[key]} disabled={saving} onChange={event => setPermissions(current => ({ ...current, [key]: event.target.checked }))} />
              {label}
            </label>)}
          </div>
          <button type="button" className="button primary full-width" disabled={saving} onClick={() => void save()}>{saving ? "Saving…" : "Save access"}</button>
          <small>Clear all permissions to revoke access.</small>
        </>}
        <div className="shared-users">
          <strong>People with access</strong>
          <small>Owner: {file.owner.email}</small>
          {shared.map(member => <button key={member.id} type="button" className="shared-user" disabled={saving} onClick={() => choose(member.id)}>
            <span>{member.email}</span>
            <small>{rights.filter(([, key]) => grants.find(grant => grant.userId === member.id)?.[key]).map(([label]) => label).join(" · ")}</small>
          </button>)}
          {!shared.length && <small>No additional users.</small>}
        </div>
      </>}
      {error && <Toast kind="error" message={error} onDismiss={() => setError("")} />}
      {notice && <Toast kind="success" message={notice} onDismiss={() => setNotice("")} />}
    </div>
  );
}
