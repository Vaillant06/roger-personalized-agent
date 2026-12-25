import React, { useEffect, useState } from "react";
import "./Sidebar.css";

export default function Sidebar({
  isOpen,
  onClose,
  chats,
  activeChatId,
  isTemporary,
  onSelectChat,
  onNewChat,
  onRenameChat,
  onDeleteChat,
  profile,
  onOpenPersonalization,
}) {
  const [menuChatId, setMenuChatId] = useState(null);
  const [editingChatId, setEditingChatId] = useState(null);
  const [editTitle, setEditTitle] = useState("");

  useEffect(() => {
    const closeMenu = () => setMenuChatId(null);
    window.addEventListener("click", closeMenu);
    return () => window.removeEventListener("click", closeMenu);
  }, []);

  const startRename = (chat) => {
    setEditingChatId(chat.id);
    setEditTitle(chat.title);
    setMenuChatId(null);
  };

  const commitRename = async (chatId) => {
    const trimmed = editTitle.trim();
    setEditingChatId(null);
    if (trimmed) {
      await onRenameChat(chatId, trimmed);
    }
  };

  return (
    <aside className={`roger-sidebar ${isOpen ? "open" : "collapsed"}`} aria-label="Chat Sidebar">
      <div className="sidebar-header">
        <div className="sidebar-brand">
          <i className="bi bi-cpu-fill sidebar-brand-icon" />
          <span className="sidebar-brand-name">Roger</span>
        </div>
        <button
          type="button"
          className="roger-icon-btn sidebar-close-btn"
          onClick={onClose}
          title="Close sidebar"
          aria-label="Close sidebar"
        >
          <i className="bi bi-layout-sidebar-inset" />
        </button>
      </div>

      <div className="sidebar-actions">
        <button type="button" className="roger-accent-btn sidebar-new-btn" onClick={onNewChat}>
          <i className="bi bi-pencil-square me-2" />
          <span>New Chat</span>
        </button>
      </div>

      <div className="sidebar-section-label">Recents</div>

      <div className="sidebar-recents">
        {chats.length === 0 ? (
          <div className="sidebar-empty">No saved chats yet</div>
        ) : (
          chats.map((chat) => {
            const isActive = !isTemporary && chat.id === activeChatId;
            return (
              <div
                key={chat.id}
                className={`sidebar-chat-item ${isActive ? "active" : ""}`}
                onClick={() => {
                  if (editingChatId !== chat.id) {
                    onSelectChat(chat.id);
                  }
                }}
              >
                {editingChatId === chat.id ? (
                  <input
                    type="text"
                    className="sidebar-rename-input"
                    value={editTitle}
                    autoFocus
                    onChange={(e) => setEditTitle(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    onBlur={() => commitRename(chat.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") commitRename(chat.id);
                      if (e.key === "Escape") setEditingChatId(null);
                    }}
                  />
                ) : (
                  <span className="sidebar-chat-title" title={chat.title}>
                    <i className="bi bi-chat-left-text me-2" />
                    {chat.title}
                  </span>
                )}

                <div className="sidebar-chat-menu-wrap" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className="sidebar-dots-btn"
                    title="Chat options"
                    aria-label="Chat options"
                    onClick={() => setMenuChatId(menuChatId === chat.id ? null : chat.id)}
                  >
                    <i className="bi bi-three-dots-vertical" />
                  </button>
                  {menuChatId === chat.id && (
                    <div className="sidebar-dropdown">
                      <button type="button" onClick={() => startRename(chat)}>
                        <i className="bi bi-pencil me-2" />
                        Rename
                      </button>
                      <button
                        type="button"
                        className="danger"
                        onClick={() => {
                          setMenuChatId(null);
                          onDeleteChat(chat.id);
                        }}
                      >
                        <i className="bi bi-trash me-2" />
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      <button
        type="button"
        className="sidebar-user-btn"
        onClick={onOpenPersonalization}
        title="Personalization settings"
      >
        <div className="sidebar-user-avatar">
          <i className="bi bi-person-fill" />
        </div>
        <div className="sidebar-user-info">
          <span className="sidebar-username">{profile.display_name || "User"}</span>
          <span className="sidebar-user-sub">Personalization</span>
        </div>
        <i className="bi bi-sliders2 sidebar-user-gear" />
      </button>
    </aside>
  );
}
