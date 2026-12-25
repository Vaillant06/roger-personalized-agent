import React, { useMemo, useRef, useState } from "react";
import { marked } from "marked";
import hljs from "highlight.js";
import "./MessageBubble.css";

marked.setOptions({
  breaks: true,
  gfm: true,
});

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function renderMarkdown(text, isStreaming) {
  const renderer = new marked.Renderer();
  renderer.code = ({ text: codeText, lang }) => {
    const language = lang && hljs.getLanguage(lang) ? lang : null;
    let highlighted;
    if (isStreaming) {
      // Skip 190-language highlightAuto during streaming so tokens render smoothly at 60fps.
      highlighted = language
        ? hljs.highlight(codeText, { language }).value
        : escapeHtml(codeText);
    } else {
      highlighted = language
        ? hljs.highlight(codeText, { language }).value
        : hljs.highlightAuto(codeText).value;
    }
    const label = language || lang || "code";
    return `
      <div class="roger-code-wrap">
        <div class="roger-code-head">
          <span>${escapeHtml(label)}</span>
          <button type="button" class="roger-copy-code-btn" data-copy="true">Copy</button>
        </div>
        <pre><code class="hljs">${highlighted}</code></pre>
      </div>
    `;
  };
  return marked.parse(text || "", { renderer });
}

const MessageBubble = React.memo(function MessageBubble({
  message,
  isStreaming,
  liveElapsedMs,
  liveStatus,
}) {
  const isUser = message.role === "user";
  const bodyRef = useRef(null);
  const [copiedMsg, setCopiedMsg] = useState(false);

  const html = useMemo(() => {
    if (isUser) return "";
    return renderMarkdown(message.content, isStreaming);
  }, [isUser, message.content, isStreaming]);

  const handleBodyClick = async (e) => {
    const btn = e.target.closest(".roger-copy-code-btn");
    if (!btn) return;
    const codeEl = btn.closest(".roger-code-wrap")?.querySelector("code");
    if (!codeEl) return;
    try {
      await navigator.clipboard.writeText(codeEl.innerText);
      btn.textContent = "Copied!";
      setTimeout(() => {
        btn.textContent = "Copy";
      }, 1500);
    } catch {
      btn.textContent = "Failed";
    }
  };

  const handleCopyFull = async () => {
    try {
      await navigator.clipboard.writeText(message.content || "");
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 1500);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const elapsedSeconds = isStreaming
    ? ((liveElapsedMs || 0) / 1000).toFixed(1)
    : message.elapsed_ms
    ? (message.elapsed_ms / 1000).toFixed(1)
    : null;

  return (
    <div className={`msg-row ${isUser ? "msg-row-user" : "msg-row-agent"}`}>
      <div className={`msg-card ${isUser ? "msg-user" : "msg-agent"}`}>
        {!isUser && (
          <div className="msg-agent-header">
            <div className="msg-agent-top">
              <span className="msg-agent-avatar">
                <i className="bi bi-cpu-fill" />
              </span>
              <span className="msg-agent-name">
                Roger {message.model_used ? `(${message.model_used})` : ""}
              </span>
              {elapsedSeconds !== null && (
                <span className="msg-elapsed" title="Elapsed time">
                  <i className="bi bi-stopwatch me-1" />
                  {elapsedSeconds}s
                </span>
              )}
            </div>
            <div className="msg-tokens-line">
              <i className="bi bi-lightning-charge me-1" />
              {isStreaming
                ? "Counting tokens..."
                : `${message.tokens_used || 0} tokens`}
            </div>
          </div>
        )}

        {message.attachments?.length > 0 && (
          <div className="msg-attachments">
            {message.attachments.map((att, idx) => (
              <span key={att.id || idx} className="msg-att-pill">
                <i
                  className={`bi ${
                    att.file_type === "pdf" ? "bi-file-earmark-pdf-fill" : "bi-image-fill"
                  } me-1`}
                />
                {att.filename}
              </span>
            ))}
          </div>
        )}

        {isUser ? (
          <div className="msg-user-text">{message.content}</div>
        ) : isStreaming && !message.content ? (
          <div className="msg-live-status">
            <span className="spinner-border spinner-border-sm me-2" role="status" />
            <span>{liveStatus || "Thinking..."}</span>
          </div>
        ) : (
          <div
            ref={bodyRef}
            className="msg-markdown"
            onClick={handleBodyClick}
            dangerouslySetInnerHTML={{ __html: html }}
          />
        )}

        {!isUser && message.sources?.length > 0 && (
          <div className="msg-sources">
            <div className="msg-sources-title">
              <i className="bi bi-globe2 me-1" />
              Sources
            </div>
            <div className="msg-sources-list">
              {message.sources.map((src, i) => (
                <a
                  key={src.url + i}
                  href={src.url}
                  target="_blank"
                  rel="noreferrer"
                  className="msg-source-chip"
                  title={src.url}
                >
                  <i className="bi bi-box-arrow-up-right me-1" />
                  {src.title || src.url}
                </a>
              ))}
            </div>
          </div>
        )}

        {!isUser && !isStreaming && message.content && (
          <div className="msg-footer-actions">
            <button type="button" className="msg-copy-btn" onClick={handleCopyFull}>
              <i className={`bi ${copiedMsg ? "bi-check2" : "bi-clipboard"} me-1`} />
              {copiedMsg ? "Copied" : "Copy reply"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
});

export default MessageBubble;
