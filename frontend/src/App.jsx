import React, { useCallback, useEffect, useRef, useState } from "react";
import { api, streamChat } from "./api.js";
import Sidebar from "./components/Sidebar/Sidebar.jsx";
import TopBar from "./components/TopBar/TopBar.jsx";
import ChatArea from "./components/ChatArea/ChatArea.jsx";
import ComposerBar from "./components/ComposerBar/ComposerBar.jsx";
import PersonalizationModal from "./components/PersonalizationModal/PersonalizationModal.jsx";
import ToastAlert from "./components/ToastAlert/ToastAlert.jsx";

export default function App() {
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth >= 768);
  const [profile, setProfile] = useState({
    display_name: "User",
    about_user: "",
    tone: "default",
    theme: "dark",
    uploads: { count: 0, total_bytes: 0 },
  });
  const [chats, setChats] = useState([]);
  const [activeChatId, setActiveChatId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [isTemporary, setIsTemporary] = useState(false);

  const [inputText, setInputText] = useState("");
  const [attachments, setAttachments] = useState([]);
  const [webSearch, setWebSearch] = useState(true);
  const [isOnline, setIsOnline] = useState(true);
  const [modelMode, setModelMode] = useState("auto");

  const [isUploading, setIsUploading] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [streamingId, setStreamingId] = useState(null);
  const [liveStatus, setLiveStatus] = useState("");
  const [liveElapsedMs, setLiveElapsedMs] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [toasts, setToasts] = useState([]);

  const abortRef = useRef(null);
  const timerRef = useRef(null);

  const pushToast = useCallback((message, type = "success") => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", profile.theme || "dark");
  }, [profile.theme]);

  const refreshSidebar = useCallback(async () => {
    const data = await api.listChats();
    setChats(data.chats || []);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const [prof, chatRes, healthRes] = await Promise.all([
          api.getProfile(),
          api.listChats(),
          api.health().catch(() => ({ online: navigator.onLine })),
        ]);
        setProfile(prof);
        setChats(chatRes.chats || []);
        setIsOnline(Boolean(healthRes.online));
      } catch (err) {
        pushToast(err.message || "Failed to connect to Roger backend", "error");
      }
    })();

    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [pushToast]);

  const handleSelectChat = async (chatId) => {
    try {
      setIsTemporary(false);
      setActiveChatId(chatId);
      setAttachments([]);
      const data = await api.getMessages(chatId);
      setMessages(data.messages || []);
      if (window.innerWidth < 768) setSidebarOpen(false);
    } catch (err) {
      pushToast(err.message || "Could not load chat", "error");
    }
  };

  const handleNewChat = () => {
    if (isGenerating) handleStop();
    setIsTemporary(false);
    setActiveChatId(null);
    setMessages([]);
    setAttachments([]);
    if (window.innerWidth < 768) setSidebarOpen(false);
  };

  const handleToggleTemporary = () => {
    if (isGenerating) handleStop();
    const next = !isTemporary;
    setIsTemporary(next);
    setActiveChatId(null);
    setMessages([]);
    setAttachments([]);
    pushToast(
      next
        ? "Temporary chat active — deletes on refresh"
        : "Switched back to saved chats",
      "success"
    );
  };

  const handleRenameChat = async (chatId, title) => {
    try {
      const updated = await api.renameChat(chatId, title);
      setChats((prev) => prev.map((c) => (c.id === chatId ? updated : c)));
      pushToast("Chat renamed", "success");
    } catch (err) {
      pushToast(err.message || "Rename failed", "error");
    }
  };

  const handleDeleteChat = async (chatId) => {
    try {
      await api.deleteChat(chatId);
      setChats((prev) => prev.filter((c) => c.id !== chatId));
      if (activeChatId === chatId) {
        setActiveChatId(null);
        setMessages([]);
      }
      pushToast("Chat deleted", "success");
    } catch (err) {
      pushToast(err.message || "Delete failed", "error");
    }
  };

  const handleToggleTheme = async () => {
    const nextTheme = profile.theme === "dark" ? "light" : "dark";
    setProfile((p) => ({ ...p, theme: nextTheme }));
    try {
      const updated = await api.updateProfile({
        display_name: profile.display_name,
        about_user: profile.about_user,
        tone: profile.tone || "default",
        theme: nextTheme,
      });
      setProfile(updated);
    } catch (err) {
      pushToast(err.message || "Could not save theme", "error");
    }
  };

  const handleSaveProfile = async (payload) => {
    try {
      const updated = await api.updateProfile(payload);
      setProfile(updated);
      pushToast("Personalization saved", "success");
    } catch (err) {
      pushToast(err.message || "Could not save personalization", "error");
    }
  };

  const handleDeleteUploads = async () => {
    try {
      const res = await api.deleteUploads();
      setProfile((p) => ({ ...p, uploads: res.uploads }));
      pushToast(`Deleted ${res.deleted_files} stored file(s)`, "success");
    } catch (err) {
      pushToast(err.message || "Could not delete stored files", "error");
    }
  };

  const handleUploadFile = async (file) => {
    setIsUploading(true);
    try {
      const res = await api.uploadFile(file, isTemporary);
      setAttachments((prev) => [...prev, res]);
      if (!isTemporary) {
        const prof = await api.getProfile();
        setProfile(prof);
      }
      pushToast(`Attached ${res.filename}`, "success");
    } catch (err) {
      pushToast(err.message || "Upload failed", "error");
    } finally {
      setIsUploading(false);
    }
  };

  const handleStop = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsGenerating(false);
    setStreamingId(null);
    setLiveStatus("");
    pushToast("Generation stopped", "error");
  };

  const handleSend = async (overrideText) => {
    const text = (typeof overrideText === "string" ? overrideText : inputText).trim();
    if ((!text && attachments.length === 0) || isGenerating) return;

    const currentAttachments = [...attachments];
    const userMsgId = `u_${Date.now()}`;
    const agentMsgId = `a_${Date.now()}`;
    const priorHistory = messages.map((m) => ({ role: m.role, content: m.content }));

    const userBubble = {
      id: userMsgId,
      role: "user",
      content: text || `Uploaded ${currentAttachments.map((a) => a.filename).join(", ")}`,
      attachments: currentAttachments.map((a) => ({
        id: a.id,
        filename: a.filename,
        file_type: a.file_type,
      })),
    };

    const agentBubble = {
      id: agentMsgId,
      role: "assistant",
      content: "",
      model_used: "",
      tokens_used: 0,
      elapsed_ms: 0,
      sources: [],
    };

    if (typeof overrideText !== "string") setInputText("");
    setAttachments([]);
    setMessages((prev) => [...prev, userBubble, agentBubble]);

    setIsGenerating(true);
    setStreamingId(agentMsgId);
    setLiveStatus("Starting...");
    setLiveElapsedMs(0);

    const startTime = performance.now();
    timerRef.current = setInterval(() => {
      setLiveElapsedMs(Math.floor(performance.now() - startTime));
    }, 100);

    const controller = new AbortController();
    abortRef.current = controller;

    let pendingTokens = "";
    let pendingModel = "";
    let rafId = null;

    const flushTokens = () => {
      rafId = null;
      if (!pendingTokens) return;
      const chunk = pendingTokens;
      const modelName = pendingModel;
      pendingTokens = "";
      setMessages((prev) =>
        prev.map((m) =>
          m.id === agentMsgId
            ? {
                ...m,
                model_used: modelName || m.model_used,
                content: m.content + chunk,
              }
            : m
        )
      );
    };

    try {
      await streamChat({
        signal: controller.signal,
        payload: {
          chat_id: isTemporary ? null : activeChatId,
          message: text,
          model_mode: modelMode,
          web_search: webSearch,
          temporary: isTemporary,
          attachment_ids: isTemporary ? [] : currentAttachments.map((a) => a.id),
          temp_attachments: isTemporary ? currentAttachments : [],
          temp_history: isTemporary ? priorHistory : [],
        },
        onEvent: (eventType, data) => {
          if (eventType === "meta" && !isTemporary && data.chat_id) {
            setActiveChatId(data.chat_id);
          } else if (eventType === "status") {
            setLiveStatus(data.status || "");
          } else if (eventType === "token") {
            if (data.model) pendingModel = data.model;
            pendingTokens += data.token || "";
            if (rafId === null) {
              rafId = requestAnimationFrame(flushTokens);
            }
          } else if (eventType === "done") {
            if (rafId !== null) {
              cancelAnimationFrame(rafId);
              rafId = null;
            }
            flushTokens();
            setMessages((prev) =>
              prev.map((m) =>
                m.id === agentMsgId
                  ? {
                      ...m,
                      model_used: data.model_used || m.model_used,
                      tokens_used: data.tokens_used || 0,
                      elapsed_ms: data.elapsed_ms || 0,
                      sources: data.sources || [],
                    }
                  : m
              )
            );
          } else if (eventType === "error") {
            if (rafId !== null) {
              cancelAnimationFrame(rafId);
              rafId = null;
            }
            flushTokens();
            throw new Error(data.error || "Model error");
          }
        },
      });

      if (!isTemporary) {
        await refreshSidebar();
      }
      pushToast("Response ready", "success");
    } catch (err) {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      flushTokens();
      if (err.name !== "AbortError") {
        pushToast(err.message || "Failed to generate reply", "error");
        setMessages((prev) =>
          prev.map((m) =>
            m.id === agentMsgId && !m.content
              ? { ...m, content: `Error: ${err.message || "Generation failed"}` }
              : m
          )
        );
      }
    } finally {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      abortRef.current = null;
      setIsGenerating(false);
      setStreamingId(null);
      setLiveStatus("");
    }
  };

  const activeChatTitle =
    chats.find((c) => c.id === activeChatId)?.title || "Roger";

  return (
    <div className="roger-app">
      {sidebarOpen && (
        <div className="roger-backdrop" onClick={() => setSidebarOpen(false)} />
      )}

      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        chats={chats}
        activeChatId={activeChatId}
        isTemporary={isTemporary}
        onSelectChat={handleSelectChat}
        onNewChat={handleNewChat}
        onRenameChat={handleRenameChat}
        onDeleteChat={handleDeleteChat}
        profile={profile}
        onOpenPersonalization={() => setModalOpen(true)}
      />

      <main className="roger-main">
        <TopBar
          sidebarOpen={sidebarOpen}
          onOpenSidebar={() => setSidebarOpen(true)}
          title={activeChatTitle}
          theme={profile.theme || "dark"}
          onToggleTheme={handleToggleTheme}
          isTemporary={isTemporary}
          onToggleTemporary={handleToggleTemporary}
        />

        <ChatArea
          messages={messages}
          streamingId={streamingId}
          liveElapsedMs={liveElapsedMs}
          liveStatus={liveStatus}
          userName={profile.display_name}
        />

        <ComposerBar
          inputText={inputText}
          onInputChange={setInputText}
          attachments={attachments}
          onUploadFile={handleUploadFile}
          onRemoveAttachment={(id) =>
            setAttachments((prev) => prev.filter((a) => a.id !== id))
          }
          webSearch={webSearch}
          onToggleWebSearch={() => setWebSearch((w) => !w)}
          isOnline={isOnline}
          modelMode={modelMode}
          onSelectModel={setModelMode}
          isGenerating={isGenerating}
          isUploading={isUploading}
          onSend={() => handleSend()}
          onStop={handleStop}
        />
      </main>

      <PersonalizationModal
        isOpen={modalOpen}
        profile={profile}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveProfile}
        onDeleteUploads={handleDeleteUploads}
      />

      <ToastAlert toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
