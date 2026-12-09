// Anchored sharing popover, rendered outside scrollable file tables.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { CloudFile, User } from "../types";
import { Icon } from "./Icon";
import { ShareForm } from "./ShareForm";

export function SharePopover({ file, user, disabled }: { file: CloudFile; user: User; disabled: boolean }) {
  const anchor = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);

  function toggle() {
    if (position) {
      setPosition(null);
      return;
    }
    const rect = anchor.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(320, window.innerWidth - 24);
    const left = Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12));
    const below = window.innerHeight - rect.bottom - 12;
    const above = rect.top - 12;
    const maxHeight = Math.min(420, window.innerHeight - 24);
    const top = below >= 260 ? rect.bottom + 6 : above >= maxHeight ? rect.top - maxHeight - 6 : Math.max(12, Math.min(rect.bottom + 6, window.innerHeight - maxHeight - 12));
    setPosition({ left, top, width, maxHeight: Math.min(maxHeight, window.innerHeight - top - 12) });
  }

  useEffect(() => {
    if (!position) return;
    function outside(event: PointerEvent) {
      if (!panel.current?.contains(event.target as Node) && !anchor.current?.contains(event.target as Node)) setPosition(null);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setPosition(null);
        anchor.current?.focus();
      }
    }
    function scroll(event: Event) {
      if (!panel.current?.contains(event.target as Node)) setPosition(null);
    }
    const close = () => setPosition(null);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", scroll, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", scroll, true);
    };
  }, [position]);

  return <>
    <button ref={anchor} type="button" className="icon-button" title={disabled ? "Only the owner or administrator can share" : "Share"} aria-label={`Share ${file.name}`} aria-expanded={!!position} disabled={disabled} onClick={toggle}>
      <Icon name="share" size={18} />
    </button>
    {position && !disabled && createPortal(
      <div ref={panel} className="share-popover" role="dialog" aria-label={`Share ${file.name}`} style={position} onDoubleClick={event => event.stopPropagation()}>
        <div className="share-popover-heading">
          <strong>Share file</strong>
          <button className="icon-button" aria-label="Close sharing" onClick={() => setPosition(null)}><Icon name="close" size={16} /></button>
        </div>
        <p className="share-file-name">{file.name}</p>
        <ShareForm file={file} user={user} />
      </div>, document.body)}
  </>;
}
