import React from "react";
import "./ToastAlert.css";

export default function ToastAlert({ toasts, onDismiss }) {
  if (!toasts.length) return null;

  return (
    <div className="roger-toast-container" aria-live="polite">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`roger-toast ${toast.type === "error" ? "toast-error" : "toast-success"}`}
          role="alert"
        >
          <i
            className={`bi ${
              toast.type === "error" ? "bi-exclamation-circle-fill" : "bi-check-circle-fill"
            }`}
          />
          <span className="roger-toast-msg">{toast.message}</span>
          <button
            type="button"
            className="roger-toast-close"
            onClick={() => onDismiss(toast.id)}
            aria-label="Close notification"
          >
            <i className="bi bi-x-lg" />
          </button>
        </div>
      ))}
    </div>
  );
}
