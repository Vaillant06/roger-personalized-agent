import React, { useEffect, useState } from "react";
import "./PersonalizationModal.css";

function formatBytes(bytes) {
  if (!bytes) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const TONE_OPTIONS = [
  { id: "default", label: "Default", hint: "Balanced length" },
  { id: "concise", label: "Concise", hint: "Short & direct" },
  { id: "detailed", label: "Detailed", hint: "In-depth & thorough" },
];

export default function PersonalizationModal({
  isOpen,
  profile,
  onClose,
  onSave,
  onDeleteUploads,
}) {
  const [displayName, setDisplayName] = useState(profile.display_name || "User");
  const [aboutUser, setAboutUser] = useState(profile.about_user || "");
  const [tone, setTone] = useState(profile.tone || "default");
  const [saving, setSaving] = useState(false);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDisplayName(profile.display_name || "User");
      setAboutUser(profile.about_user || "");
      setTone(profile.tone || "default");
    }
  }, [isOpen, profile]);

  if (!isOpen) return null;

  const uploadsCount = profile.uploads?.count || 0;
  const uploadsBytes = profile.uploads?.total_bytes || 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        display_name: displayName.trim() || "User",
        about_user: aboutUser.trim(),
        tone,
        theme: profile.theme || "dark",
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    setClearing(true);
    try {
      await onDeleteUploads();
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="roger-modal-overlay" onClick={onClose}>
      <div
        className="roger-modal-card roger-panel"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="personalization-title"
      >
        <div className="modal-card-header">
          <h5 id="personalization-title" className="mb-0 d-flex align-items-center gap-2">
            <i className="bi bi-person-gear text-orange" />
            Personalization
          </h5>
          <button type="button" className="roger-icon-btn" onClick={onClose} aria-label="Close">
            <i className="bi bi-x-lg" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-card-body">
          <div className="mb-3">
            <label className="form-label fw-semibold" htmlFor="roger-display-name">
              What should Roger call you?
            </label>
            <input
              id="roger-display-name"
              type="text"
              className="form-control roger-input"
              maxLength={60}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your name"
            />
          </div>

          <div className="mb-3">
            <label className="form-label fw-semibold" htmlFor="roger-about-user">
              About you (used by the model to personalize answers)
            </label>
            <textarea
              id="roger-about-user"
              className="form-control roger-input"
              rows={4}
              maxLength={1500}
              value={aboutUser}
              onChange={(e) => setAboutUser(e.target.value)}
              placeholder="e.g., I'm a CS student on Ubuntu using Python and React. Explain with examples.  "
            />
          </div>

          <div className="mb-3">
            <label className="form-label fw-semibold">Response Tone</label>
            <div className="modal-tone-grid" role="radiogroup" aria-label="Response Tone">
              {TONE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={tone === opt.id}
                  className={`modal-tone-btn ${tone === opt.id ? "active" : ""}`}
                  onClick={() => setTone(opt.id)}
                >
                  <span className="modal-tone-label">{opt.label}</span>
                  <small className="modal-tone-hint">{opt.hint}</small>
                </button>
              ))}
            </div>
          </div>

          <div className="modal-storage-box">
            <div>
              <div className="fw-semibold">Stored Images &amp; PDFs</div>
              <div className="small text-muted-custom">
                {uploadsCount} file(s) stored ({formatBytes(uploadsBytes)}) in uploads/
              </div>
            </div>
            <button
              type="button"
              className="btn btn-outline-danger rounded-3 btn-sm"
              disabled={clearing}
              onClick={handleClear}
            >
              <i className="bi bi-trash3 me-1" />
              {clearing ? "Deleting..." : "Delete Files"}
            </button>
          </div>

          <div className="modal-help-box">
            <div className="modal-help-title">
              <i className="bi bi-question-circle me-2" />
              Help — What Roger Can Do
            </div>
            <ul className="modal-help-list">
              <li>
                <i className="bi bi-code-slash me-2" />
                <span>
                  <strong>Coding Help</strong> (<code>qwen2.5-coder:3b</code>): Paste code to debug,
                  ask syntax/error questions, or request new functions.
                </span>
              </li>
              <li>
                <i className="bi bi-globe2 me-2" />
                <span>
                  <strong>Live Web Search &amp; URLs</strong>: Searches the web when online (using
                  the Web Search toggle) or reads pasted <code>https://</code> links.
                </span>
              </li>
              <li>
                <i className="bi bi-file-earmark-richtext me-2" />
                <span>
                  <strong>PDF &amp; Image Q&amp;A</strong> (<code>qwen2.5vl:3b</code>): Click{" "}
                  <strong>+</strong> in the typing bar to upload PDFs or images for summaries and
                  explanations.
                </span>
              </li>
            </ul>
          </div>

          <div className="modal-card-footer">
            <button type="button" className="roger-icon-btn px-3" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="roger-accent-btn px-4 py-2 fw-semibold" disabled={saving}>
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
