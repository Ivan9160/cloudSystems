import { useMemo, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import type { CloudFile, User } from "../types";
import type { useFiles } from "../hooks/useFiles";
import { FileBadge } from "../components/FileBadge";
import { FileDetails } from "../components/FileDetails";
import { Icon } from "../components/Icon";
import { SharePopover } from "../components/SharePopover";
import { fileKind, formatBytes, formatDate } from "../utils/files";
export function FilesPage({ user, store, selectedId, select, openUpload, search }: {
  search: string;
  user: User;
  store: ReturnType<typeof useFiles>;
  selectedId: string | null;
  select: (id: string | null) => void;
  openUpload: () => void;
}) {

  const [kind, setKind] = useState("all");
  const [scope, setScope] = useState("all");
  const [sort, setSort] = useState("recent");
  const [view, setView] = useState<"list" | "grid">("list");
  const [dragging, setDragging] = useState(false);
  const pointer = useRef<string>("mouse");
  const selected = store.files.find(file => file.id === selectedId);
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return store.files.filter(file => ((!query || `${file.name} ${file.owner.email} ${file.latestVersion?.mimeType ?? ""}`.toLowerCase().includes(query)) &&
      (kind === "all" || fileKind(file) === kind) &&
      (scope === "all" || (scope === "mine" ? file.owner.id === user.id : file.owner.id !== user.id)))).sort((a, b) => sort === "name" ? a.name.localeCompare(b.name) : sort === "size" ? (b.latestVersion?.size ?? 0) - (a.latestVersion?.size ?? 0) : b.updatedAt.localeCompare(a.updatedAt));
  }, [store.files, search, kind, scope, sort, user.id]);
  function openDetails(file: CloudFile) {
    select(file.id);
  }

  function preview(file: CloudFile) {
    if (file.latestVersion && file.permissions.canRead) {
      void store.preview(file.id, file.latestVersion.version);
    }
  }

  function rememberPointer(event: PointerEvent) {
    pointer.current = event.pointerType;
  }

  function handleFileClick(event: MouseEvent, file: CloudFile) {
    if (!event.currentTarget.contains(event.target as Node) || (event.target as Element).closest(".file-actions")) return;
    if (pointer.current === "touch" || pointer.current === "pen") {
      preview(file);
    }
  }

  function handleFileDoubleClick(event: MouseEvent, file: CloudFile) {
    if (pointer.current === "mouse" && event.currentTarget.contains(event.target as Node) && !(event.target as Element).closest(".file-actions")) {
      preview(file);
    }
  }

  function handleKeyboardPreview(event: MouseEvent, file: CloudFile) {
    if (event.detail === 0) {
      event.stopPropagation();
      preview(file);
    }
  }

  function access(file: CloudFile) {
    const rights = [
      [file.permissions.canRead, "Read"],
      [file.permissions.canWrite, "Write"],
      [file.permissions.canUpdate, "Update"]
    ] as const;
    return rights.filter(([allowed]) => allowed).map(([, label]) => label).join(" · ") || "None";
  }
  function actions(file: CloudFile) {
    const canShare = user.role === "ADMIN" || file.owner.id === user.id;
    return (<div className="file-actions">

      <button className="icon-button" title="Download" aria-label={`Download ${file.name}`} disabled={!file.latestVersion || !file.permissions.canRead} onClick={() => file.latestVersion && void store.download(file.id, file.latestVersion.version)}>

        <Icon name="download" size={18} />

      </button>

      <SharePopover file={file} user={user} disabled={!canShare} />

      <button className="icon-button" title="Information" aria-label={`Information about ${file.name}`} onClick={() => openDetails(file)}>

        <Icon name="info" size={18} />

      </button>

    </div>);
  }
  return (<div className="page-stack files-page">


    <div className="page-heading">

      <div>

        <span className="eyebrow">FILE MANAGEMENT</span>

        <h1>Files</h1>

        <p>Browse, upload and manage your cloud documents.</p>

      </div>

      <div className="heading-actions">

        <button className="button secondary" onClick={() => void store.refresh()} disabled={store.loading}><Icon name="refresh" size={17} /> Refresh</button>

        <button className="button primary" onClick={openUpload} disabled={!!store.uploading}><Icon name="upload" size={18} /> Upload files</button>

      </div>

    </div>


    <div className={`files-layout ${selected ? "has-detail" : ""}`}>
      <div className="files-main">
    <button className={`drop-zone ${dragging ? "dragging" : ""}`} disabled={!!store.uploading} onClick={openUpload} onDragOver={event => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={event => {
      event.preventDefault();
      setDragging(false);
      if (!store.uploading)
        void store.upload(Array.from(event.dataTransfer.files));
    }}>

      <span className="drop-icon">

        <Icon name="upload" size={24} />

      </span>

      <span>

        <strong>Drag and drop files here</strong>

        <small>or click to browse your device</small>

      </span>

      <span className="drop-cta">Browse files <Icon name="chevron" size={16} /></span>

    </button>


      <section className="panel file-browser">


        <div className="browser-toolbar">

          <div className="scope-tabs">

            {[{ value: "all", label: "All files" }, { value: "mine", label: "My files" }, { value: "others", label: user.role === "ADMIN" ? "Other owners" : "Shared with me" }].map(tab => <button className={scope === tab.value ? "selected" : ""} onClick={() => setScope(tab.value)} key={tab.value}>

              {tab.label}

            </button>)}

          </div>

          <div className="filter-row">

            <select aria-label="File type" value={kind} onChange={event => setKind(event.target.value)}>

              <option value="all">All types</option>

              <option value="document">Documents</option>

              <option value="image">Images</option>

              <option value="media">Media</option>

              <option value="other">Other</option>

            </select>

            <select aria-label="Sort files" value={sort} onChange={event => setSort(event.target.value)}>

              <option value="recent">Last modified</option>

              <option value="name">Name A–Z</option>

              <option value="size">Largest first</option>

            </select>

            <div className="view-toggle">

              <button className={view === "list" ? "selected" : ""} aria-label="List view" aria-pressed={view === "list"} onClick={() => setView("list")}>

                <Icon name="list" size={18} />

              </button>

              <button className={view === "grid" ? "selected" : ""} aria-label="Grid view" aria-pressed={view === "grid"} onClick={() => setView("grid")}>

                <Icon name="grid" size={18} />

              </button>

            </div>

          </div>

          <small className="muted">

            {`${filtered.length} ${filtered.length === 1 ? "file" : "files"}`}

          </small>

        </div>


        {store.loading && !store.files.length ? <div className="empty">Loading files…</div> : !filtered.length ? <div className="empty">

          <Icon name="folder" size={42} />

          <h3>

            {store.files.length ? "No matching files" : "Your storage is empty"}

          </h3>

          <p>

            {store.files.length ? "Try a different search or filter." : "Upload a document or photo to get started."}

          </p>

          {!store.files.length && <button className="button primary" onClick={openUpload} disabled={!!store.uploading}>Upload files</button>}

        </div> : view === "list" ? <div className="table-wrap">

          <table className="file-table">

            <thead>

              <tr>

                <th>Type</th>

                <th>Name</th>

                <th>Modified</th>

                <th>Owner</th>

                <th>Your access</th>

                <th>Actions</th>

              </tr>

            </thead>

            <tbody>

              {filtered.map(file => (<tr key={file.id} onPointerDown={rememberPointer} onClick={event => handleFileClick(event, file)} onDoubleClick={event => handleFileDoubleClick(event, file)} className={selectedId === file.id ? "selected-row" : ""}>

                <td className="file-type-cell">
                  <FileBadge file={file} />
                </td>

                <td>

                  <button className="file-name-button" title="Open preview (double-click with a mouse)" onClick={event => handleKeyboardPreview(event, file)}>

                    <span>

                      <strong>
                        {file.name}
                      </strong>

                      <small>
                        {file.latestVersion ? `${formatBytes(file.latestVersion.size)} · v${file.latestVersion.version}` : "Not ready"}
                      </small>

                    </span>

                  </button>

                </td>

                <td>
                  {formatDate(file.updatedAt)}
                </td>

                <td className="file-owner" title={file.owner.email}>
                  {file.owner.email}
                </td>

                <td className="file-access">
                  {access(file)}
                </td>

                <td>
                  {actions(file)}
                </td>

              </tr>))}

            </tbody>

          </table>

        </div> : <div className="file-grid">

          {filtered.map(file => <article className={`file-card ${selectedId === file.id ? "selected-row" : ""}`} key={file.id} onPointerDown={rememberPointer} onClick={event => handleFileClick(event, file)} onDoubleClick={event => handleFileDoubleClick(event, file)}>

            <button className="file-card-main" title="Open preview (double-click with a mouse)" onClick={event => handleKeyboardPreview(event, file)}>

              <FileBadge file={file} />

              <strong>

                {file.name}

              </strong>

              <small>

                {file.owner.email}

              </small>

              <small>

                {formatDate(file.updatedAt)}

              </small>

              <small>
                {access(file)}
              </small>

            </button>

            <div className="file-card-footer">

              <span>

                {file.latestVersion ? `${formatBytes(file.latestVersion.size)} · v${file.latestVersion.version}` : "Not ready"}

              </span>

              {actions(file)}

            </div>

          </article>)}

        </div>}

      </section>
      </div>

      {selected && <FileDetails key={selected.id} file={selected} user={user} revision={store.revision} uploading={!!store.uploading} close={() => select(null)} download={store.download} preview={store.preview} upload={store.upload} />}

    </div>

  </div>);
}
