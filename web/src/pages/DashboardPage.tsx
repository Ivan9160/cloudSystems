import type { CloudFile, User } from "../types";
import { formatBytes, formatDate, fileKind } from "../utils/files";
import { Icon } from "../components/Icon";
import { FileBadge } from "../components/FileBadge";
export function DashboardPage({ user, files, loading, openFiles, openFile, upload }: {
  user: User;
  files: CloudFile[];
  loading: boolean;
  openFiles: () => void;
  openFile: (id: string) => void;
  upload: () => void;
}) {
  const ready = files.filter(file => file.latestVersion);
  const total = ready.reduce((sum, file) => sum + (file.latestVersion?.size ?? 0), 0);
  const categories = ["document", "image", "media", "other"];
  const stats = [
    { label: "Available files", value: ready.length, icon: "folder", caption: "With a completed version" },
    { label: "Current file size", value: formatBytes(total), icon: "database", caption: "Latest versions only" },
    { label: "Owned files", value: files.filter(file => file.owner.id === user.id).length, icon: "file", caption: "Created by you" },
    { label: user.role === "ADMIN" ? "Other owners' files" : "Shared with you", value: files.filter(file => file.owner.id !== user.id).length, icon: "users", caption: "Accessible to your account" }
  ];
  return (<div className="page-stack dashboard-page">


    <div className="page-heading">

      <div>

        <h1>Overview</h1>

        <p>Good to see you, {user.email.split("@")[0]}.</p>

      </div>

      <button className="button primary" onClick={openFiles}>Explore files <Icon name="arrow" size={18} /></button>

    </div>


    <section className="stats-grid">

      {stats.map(stat => <article className="panel stat-card" key={stat.label}>

        <span className="stat-icon">

          <Icon name={stat.icon} />

        </span>

        <span className="muted">

          {stat.label}

        </span>

        <strong>

          {loading ? "…" : stat.value}

        </strong>

        <small>

          {stat.caption}

        </small>

      </article>)}

    </section>


    <div className="dashboard-grid">


      <section className="panel panel-padding">

        <div className="section-heading">

          <div>

            <h2>Recent files</h2>

            <p>Last modified files in your workspace</p>

          </div>

          <button className="text-button" onClick={openFiles}>View all <Icon name="chevron" size={15} /></button>

        </div>

        {loading ? <p className="muted">Loading files…</p> : files.length ? <div className="recent-list">

          {[...files].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5).map(file => <button className="recent-row" key={file.id} onClick={() => openFile(file.id)}>

            <FileBadge file={file} />

            <span className="recent-name">

              <strong>

                {file.name}

              </strong>

              <small>

                {formatDate(file.updatedAt)}

              </small>

            </span>

            <span className="recent-size">

              {file.latestVersion ? formatBytes(file.latestVersion.size) : "Not ready"}

            </span>

            <Icon name="chevron" size={16} />

          </button>)}

        </div> : <div className="empty compact">

          <Icon name="folder" size={32} />

          <h3>No files yet</h3>

          <button className="button secondary" onClick={upload}>Upload a file</button>

        </div>}

      </section>


      <section className="panel panel-padding">

        <div className="section-heading">

          <div>

            <h2>File breakdown</h2>

            <p>Latest version sizes by type</p>

          </div>

          <Icon name="database" />

        </div>

        <div className="storage-total">

          {loading ? "…" : formatBytes(total)}

          <small>Current accessible data</small>

        </div>

        <div className="storage-bar">

          {categories.map(kind => <span key={kind} className={kind} style={{ width: `${total ? ready.filter(file => fileKind(file) === kind).reduce((sum, file) => sum + file.latestVersion!.size, 0) / total * 100 : 0}%` }} />)}

        </div>

        <div className="legend">

          {categories.map(kind => <div key={kind}>

            <span className={`legend-dot ${kind}`} />

            <span>

              {kind === "other" ? "Other" : kind === "media" ? "Media" : `${kind[0].toUpperCase()}${kind.slice(1)}s`}

            </span>

            <strong>

              {ready.filter(file => fileKind(file) === kind).length}

            </strong>

          </div>)}

        </div>

        <small className="muted">Previous versions are not included in this total.</small>

      </section>

    </div>

  </div>);
}
