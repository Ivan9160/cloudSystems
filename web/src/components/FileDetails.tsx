import { Toast } from "./Toast";
import { useEffect, useState } from "react";
import { api } from "../api";
import type { CloudFile, User, Version } from "../types";
import { formatBytes, formatDate } from "../utils/files";
import { FileBadge } from "./FileBadge";
import { Icon } from "./Icon";
import { ShareForm } from "./ShareForm";
export function FileDetails({ file, user, revision, uploading, close, download, preview, upload }: {
  file: CloudFile;
  user: User;
  revision: number;
  uploading: boolean;
  close: () => void;
  download: (id: string, version: number) => void;
  preview: (id: string, version: number) => void;
  upload: (files: File[], existing: CloudFile) => void;
}) {
  const [versions, setVersions] = useState<Version[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sharing, setSharing] = useState(false);
  const canShare = user.role === "ADMIN" || file.owner.id === user.id;
  const canUpload = file.latestVersion ? file.permissions.canUpdate : file.permissions.canWrite;
  useEffect(() => {
    let active = true;
    setLoading(true);
    api<Version[]>(`/files/${file.id}/versions`)
      .then(data => {
        if (active)
          setVersions(data);
      })
      .catch(cause => {
        if (active)
          setError(cause.message);
      })
      .finally(() => {
        if (active)
          setLoading(false);
      });
    return () => { active = false; };
  }, [file.id, revision]);
  return (<aside className="panel detail-panel" aria-label="File details">


    <div className="section-heading">

      <h2>File details</h2>

      <button className="icon-button" aria-label="Close details" onClick={close}>

        <Icon name="close" />

      </button>

    </div>


    <div className="detail-body">

      <div className="detail-title">

        <FileBadge file={file} />

        <h3>

          {file.name}

        </h3>

        <span className="muted">

          {file.latestVersion?.mimeType ?? "No completed version"}

        </span>

      </div>


      <div className="detail-actions">


        <button className="button primary" disabled={!file.latestVersion || !file.permissions.canRead} onClick={() => file.latestVersion && download(file.id, file.latestVersion.version)}><Icon name="download" size={17} /> Download</button>


        <button className="button secondary" disabled={!file.latestVersion || !file.permissions.canRead} onClick={() => file.latestVersion && preview(file.id, file.latestVersion.version)}>
          <Icon name="eye" size={17} /> Preview
        </button>

        {canUpload && <label className={`button secondary ${uploading ? "disabled" : ""}`}>

          <Icon name="upload" size={17} />

          {file.latestVersion ? "New version" : "Upload content"}

          <input className="visually-hidden" type="file" disabled={uploading} onChange={event => {
            if (event.target.files?.[0])
              upload([event.target.files[0]], file);
            event.target.value = "";
          }} />

        </label>}

      </div>


      <dl className="metadata">


        <div>

          <dt>Size</dt>

          <dd>

            {file.latestVersion ? formatBytes(file.latestVersion.size) : "—"}

          </dd>

        </div>


        <div>

          <dt>Ready version</dt>

          <dd>

            {file.latestVersion ? `v${file.latestVersion.version}` : "—"}

          </dd>

        </div>


        <div>

          <dt>Owner</dt>

          <dd>

            {file.owner.email}

          </dd>

        </div>


        <div>

          <dt>Created</dt>

          <dd>

            {formatDate(file.createdAt)}

          </dd>

        </div>


        <div>

          <dt>Modified</dt>

          <dd>

            {formatDate(file.updatedAt)}

          </dd>

        </div>


        <div>

          <dt>Version date</dt>

          <dd>
            {file.latestVersion ? formatDate(file.latestVersion.createdAt) : "—"}
          </dd>

        </div>


        <div>

          <dt>Last uploaded by</dt>

          <dd>

            {file.latestVersion?.createdBy.email ?? "—"}

          </dd>

        </div>

      </dl>


      <div className="detail-section">

        <h3>Your permissions</h3>

        <div className="permission-chips">

          {([["Read", "canRead"], ["Write", "canWrite"], ["Update", "canUpdate"]] as const).map(([label, key]) => <span className={`chip ${file.permissions[key] ? "allowed" : ""}`} key={key}>

            {file.permissions[key] && <Icon name="check" size={13} />}

            {label}

          </span>)}

        </div>

        <button className="button secondary full-width" disabled={!canShare} aria-expanded={sharing} onClick={() => setSharing(value => !value)}>
          <Icon name="users" size={17} /> Manage access
        </button>
        {canShare && sharing && <ShareForm file={file} user={user} />}

      </div>


      {error && <Toast kind="error" message={error} onDismiss={() => setError("")} />}


      <div className="detail-section">

        <h3>Version history</h3>

        {loading ? <p className="muted">Loading versions…</p> : !versions.length ? <p className="muted">No completed versions.</p> : <div className="version-list">

          {versions.map(version => <div className="version-row" key={version.version}>

            <span className="version-icon">

              <Icon name="clock" size={17} />

            </span>

            <div>

              <strong>Version {version.version} {version.version === file.latestVersion?.version && <span className="chip allowed">Latest</span>}</strong>

              <small>{formatDate(version.createdAt)} · {formatBytes(version.size)}</small>

              <small>

                {version.createdBy.email}

              </small>

            </div>

            <button className="icon-button" title={`Download version ${version.version}`} aria-label={`Download version ${version.version}`} onClick={() => download(file.id, version.version)}>

              <Icon name="download" size={17} />

            </button>

          </div>)}

        </div>}

      </div>

    </div>

  </aside>);
}
