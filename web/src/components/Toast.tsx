// Shared floating notifications, independent of page layout.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./Icon";

const ToastHostContext = createContext<HTMLDivElement | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);

  return (
    <ToastHostContext.Provider value={host}>
      {children}
      {createPortal(<div className="toast-stack" ref={setHost} />, document.body)}
    </ToastHostContext.Provider>
  );
}

export function Toast({ message, kind, onDismiss }: {
  message: string;
  kind: "success" | "error" | "progress";
  onDismiss?: () => void;
}) {
  const host = useContext(ToastHostContext);
  const dismiss = useRef(onDismiss);

  useEffect(() => {
    dismiss.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    if (!host || !message || kind === "progress") return;

    const timer = window.setTimeout(() => dismiss.current?.(), 5000);
    return () => window.clearTimeout(timer);
  }, [host, message, kind]);

  if (!host || !message) return null;

  return createPortal(
    <div key={message} className={`message ${kind} toast ${kind === "progress" ? "toast-persistent" : "toast-timed"}`} role={kind === "error" ? "alert" : "status"}>
      {kind === "progress" ? <span className="spinner" /> : <Icon name={kind === "success" ? "check" : "info"} size={19} />}
      <span className="toast-text">{message}</span>
      {onDismiss && (
        <button type="button" className="icon-button" aria-label="Dismiss notification" onClick={onDismiss}>
          <Icon name="close" size={17} />
        </button>
      )}
    </div>,
    host
  );
}
