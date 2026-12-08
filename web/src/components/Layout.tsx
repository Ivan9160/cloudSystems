import type { ReactNode } from "react";
import type { Page, User } from "../types";
import { Icon } from "./Icon";
import { ThemeSwitch } from "./ThemeSwitch";
export function Brand({ heading = false }: { heading?: boolean }) {
  const Tag = heading ? "h1" : "div";

  return (
    <Tag className={heading ? "brand login-brand" : "brand"}>
      <span className="brand-mark"><Icon name="cloudsync" size={28} /></span>
      <span>Cloud<span className="brand-accent">Sync</span></span>
    </Tag>
  );
}
export function Layout({ user, page, navigate, logout, busy, search, onSearch, onUpload, children }: {
  user: User;
  page: Page;
  navigate: (page: Page) => void;
  logout: () => void;
  busy: boolean;
  search: string;
  onSearch: (value: string) => void;
  onUpload: () => void;
  children: ReactNode;
}) {
  function link(target: Page, label: string, icon: string) {
    return (<button className={`nav-link ${page === target ? "active" : ""}`} title={label} aria-label={label} aria-current={page === target ? "page" : undefined} onClick={() => navigate(target)}>

      <Icon name={icon} />

      <span>
        {label}
      </span>

    </button>);
  }
  return (<div className="shell">

    <aside className="sidebar">

      <Brand />

      <nav className="navigation" aria-label="Main navigation">

        <button
          className="button primary sidebar-upload"
          type="button"
          title="Upload files"
          aria-label="Upload files"
          disabled={busy}
          onClick={onUpload}
        >
          <Icon name="upload" size={20} />
          <span>Upload files</span>
        </button>

        {link("dashboard", "Overview", "dashboard")}

        {link("files", "Files", "folder")}

      </nav>

      <div className="sidebar-bottom">

        {user.role === "ADMIN" && link("admin", "Administration", "shield")}

        <div className="profile">

          <span className="avatar">
            {user.email.slice(0, 2).toUpperCase()}
          </span>

          <div className="profile-text">

            <strong>
              {user.email}
            </strong>

            <small>
              {user.role === "ADMIN" ? "Administrator" : "Member"}
            </small>

          </div>

          <button className="icon-button" title="Sign out" aria-label="Sign out" disabled={busy} onClick={logout}>

            <Icon name="logout" />

          </button>

        </div>

        <button className="nav-link mobile-logout" aria-label="Sign out" disabled={busy} onClick={logout}>
          <Icon name="logout" />
          <span>Sign out</span>
        </button>

      </div>

    </aside>

    <div className="workspace">

      <header className="topbar">

        <label className="search-box global-search">

          <Icon name="search" size={19} />

          <input aria-label="Search files" placeholder="Search files…" value={search} onChange={event => onSearch(event.target.value)} onKeyDown={event => {
            if (event.key === "Enter")
              navigate("files");
          }} />

          {search && <button className="icon-button" aria-label="Clear search" onClick={() => onSearch("")}>
            <Icon name="close" size={15} />
          </button>}

        </label>

        <ThemeSwitch />

      </header>

      <main className="main-content">
        {children}
      </main>

    </div>

  </div>);
}
