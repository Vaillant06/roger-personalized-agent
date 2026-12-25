import React, { useEffect, useRef } from "react";
import MessageBubble from "../MessageBubble/MessageBubble.jsx";
import "./ChatArea.css";

export default function ChatArea({
  messages,
  streamingId,
  liveElapsedMs,
  liveStatus,
  userName,
}) {
  const areaRef = useRef(null);
  const prevLenRef = useRef(0);

  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const isNewMessage = messages.length !== prevLenRef.current;
    prevLenRef.current = messages.length;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (isNewMessage || distanceFromBottom < 140) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, liveStatus]);

  return (
    <section ref={areaRef} className="roger-chat-area" aria-label="Messages">
      {messages.length === 0 ? (
        <div className="chat-empty-state">
          <div className="chat-empty-badge">
            <i className="bi bi-cpu-fill" />
          </div>
          <h4 className="fw-bold mb-1">Hi {userName || "there"}, I&apos;m Roger</h4>
          <p className="chat-empty-sub mb-0">
            Your local Ollama assistant for coding, PDF &amp; image Q&amp;A, and live web search.
          </p>
        </div>
      ) : (
        <div className="chat-messages-list">
          {messages.map((msg) => (
            <MessageBubble
              key={msg.id}
              message={msg}
              isStreaming={msg.id === streamingId}
              liveElapsedMs={liveElapsedMs}
              liveStatus={liveStatus}
            />
          ))}
        </div>
      )}
    </section>
  );
}
