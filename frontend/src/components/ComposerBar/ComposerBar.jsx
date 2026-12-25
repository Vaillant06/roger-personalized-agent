import React, { useEffect, useRef, useState } from "react";
import "./ComposerBar.css";

const MODEL_OPTIONS = [
  {
    id: "auto",
    label: "Auto",
    hint: "Auto-routes: qwen2.5vl:3b for images/scanned PDFs, qwen2.5-coder:3b for chat & coding",
  },
  {
    id: "qwen2.5vl:3b",
    label: "qwen2.5vl:3b",
    hint: "Best for image uploads, screenshots, and scanned PDFs",
  },
  {
    id: "qwen2.5-coder:3b",
    label: "qwen2.5-coder:3b",
    hint: "Best for coding tasks, syntax questions, and general chat/PDF text",
  },
];

export default function ComposerBar({
  inputText,
  onInputChange,
  attachments,
  onUploadFile,
  onRemoveAttachment,
  webSearch,
  onToggleWebSearch,
  isOnline,
  modelMode,
  onSelectModel,
  isGenerating,
  isUploading,
  onSend,
  onStop,
}) {
  const fileInputRef = useRef(null);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);

  useEffect(() => {
    const close = () => setModelMenuOpen(false);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, []);

  const currentModel = MODEL_OPTIONS.find((m) => m.id === modelMode) || MODEL_OPTIONS[0];

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!isGenerating) onSend();
    }
  };

  const handleFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    for (const f of files) {
      await onUploadFile(f);
    }
  };

  return (
    <div className="roger-composer-wrap">
      <div className="composer-top-strip">
        <div className="composer-attachments-row">
          {attachments.map((att) => (
            <span key={att.id} className="composer-att-chip">
              <i
                className={`bi ${
                  att.file_type === "pdf" ? "bi-file-earmark-pdf-fill" : "bi-image-fill"
                } me-1`}
              />
              <span className="composer-att-name">{att.filename}</span>
              <button
                type="button"
                className="composer-att-remove"
                onClick={() => onRemoveAttachment(att.id)}
                aria-label={`Remove ${att.filename}`}
              >
                <i className="bi bi-x" />
              </button>
            </span>
          ))}
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={webSearch}
          className={`composer-web-toggle ${webSearch ? "active" : ""}`}
          onClick={onToggleWebSearch}
          title={
            isOnline
              ? "Live web search (works when online)"
              : "Currently offline — web search will skip until online"
          }
        >
          <i className={`bi ${webSearch ? "bi-globe2" : "bi-wifi-off"}`} />
          <span>Web Search</span>
          {!isOnline && <span className="composer-offline-dot" title="Offline" />}
          <span className="composer-switch-track" aria-hidden="true">
            <span className="composer-switch-thumb" />
          </span>
        </button>
      </div>

      <div className="composer-box roger-panel">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,.pdf,application/pdf"
          multiple
          hidden
          onChange={handleFiles}
        />

        <button
          type="button"
          className="roger-icon-btn composer-plus-btn"
          disabled={isUploading || isGenerating}
          onClick={() => fileInputRef.current?.click()}
          title="Upload image or PDF"
          aria-label="Upload image or PDF"
        >
          {isUploading ? (
            <span className="spinner-border spinner-border-sm" role="status" />
          ) : (
            <i className="bi bi-plus-lg" />
          )}
        </button>

        <textarea
          className="composer-textarea"
          rows={1}
          value={inputText}
          onChange={(e) => onInputChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask Roger anything..."
        />

        <div className="composer-right-controls">
          <div className="composer-model-wrap" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="composer-model-btn"
              onClick={() => setModelMenuOpen(!modelMenuOpen)}
              title={currentModel.hint}
            >
              <i className="bi bi-stars me-1" />
              <span className="composer-model-label">{currentModel.label}</span>
              <i className="bi bi-chevron-up ms-1 small" />
            </button>

            {modelMenuOpen && (
              <div className="composer-model-menu">
                {MODEL_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`composer-model-option ${opt.id === modelMode ? "selected" : ""}`}
                    onClick={() => {
                      onSelectModel(opt.id);
                      setModelMenuOpen(false);
                    }}
                  >
                    <div className="composer-opt-title">
                      <span>{opt.label}</span>
                      {opt.id === modelMode && <i className="bi bi-check-lg" />}
                    </div>
                    <small className="composer-opt-hint">{opt.hint}</small>
                  </button>
                ))}
              </div>
            )}
          </div>

          {isGenerating ? (
            <button
              type="button"
              className="roger-accent-btn composer-send-btn"
              onClick={onStop}
              title="Stop agent"
              aria-label="Stop agent"
            >
              <i className="bi bi-pause-fill" />
            </button>
          ) : (
            <button
              type="button"
              className="roger-accent-btn composer-send-btn"
              disabled={!inputText.trim() && attachments.length === 0}
              onClick={onSend}
              title="Send message"
              aria-label="Send message"
            >
              <i className="bi bi-arrow-up" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
