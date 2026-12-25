import React from "react";
import "./TopBar.css";

export default function TopBar({
  sidebarOpen,
  onOpenSidebar,
  title,
  theme,
  onToggleTheme,
  isTemporary,
  onToggleTemporary,
}) {
  return (
    <header className="roger-topbar">
      <div className="topbar-left">
        {!sidebarOpen && (
          <button
            type="button"
            className="roger-icon-btn"
            onClick={onOpenSidebar}
            title="Open sidebar"
            aria-label="Open sidebar"
          >
            <i className="bi bi-layout-sidebar" />
          </button>
        )}
        <div className="topbar-title-wrap">
          <span className="topbar-title" title={title}>
            {isTemporary ? "Temporary Chat" : title || "Roger"}
          </span>
          {isTemporary && (
            <span className="topbar-temp-pill">
              <i className="bi bi-incognito me-1" />
              Deletes on refresh
            </span>
          )}
        </div>
      </div>

      <div className="topbar-right">
        <button
          type="button"
          className="roger-icon-btn"
          onClick={onToggleTheme}
          title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          aria-label="Toggle theme"
        >
          <i className={`bi ${theme === "dark" ? "bi-sun-fill" : "bi-moon-stars-fill"}`} />
        </button>

        <button
          type="button"
          className={`topbar-temp-btn ${isTemporary ? "active" : ""}`}
          onClick={onToggleTemporary}
          title="Temporary chat (not saved, clears on refresh)"
        >
          <i className="bi bi-incognito me-md-2" />
          <span className="d-none d-md-inline">
            {isTemporary ? "Exit Temp Chat" : "Temporary Chat"}
          </span>
        </button>
      </div>
    </header>
  );
}
