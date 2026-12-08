import { useEffect, useRef, useState, type ReactNode } from "react";
import Markdown from "react-markdown";
import {
  X,
  Plus,
  Pencil,
  Check,
  Target,
  Bookmark,
  FlaskConical,
  CircleHelp,
  Pin,
} from "lucide-react";
import { memoryLabels, type Memory } from "./domain";

export function Brand({ small = false }: { small?: boolean }) {
  return (
    <span className={`brand ${small ? "small" : ""}`}>
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <path d="M8 28V14a8 8 0 0 1 16 0v13a4 4 0 0 0 8 0V12" />
      </svg>
      {!small && (
        <span>
          relay<span className="brand-dot">.</span>
        </span>
      )}
    </span>
  );
}
export function RichText({ children }: { children: string }) {
  return (
    <div className="prose">
      <Markdown
        components={{
          a: ({ children, ...props }) => (
            <a {...props} target="_blank" rel="noopener noreferrer">
              {children}
            </a>
          ),
          img: ({ alt }) => <span>[Image: {alt}]</span>,
        }}
      >
        {children}
      </Markdown>
    </div>
  );
}
export function Modal({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? "modal wide" : "modal"}
      aria-labelledby="dialog-title"
      onCancel={onClose}
      onClick={(e) => {
        if (
          e.target === e.currentTarget &&
          (e.clientX < e.currentTarget.getBoundingClientRect().left ||
            e.clientX > e.currentTarget.getBoundingClientRect().right ||
            e.clientY < e.currentTarget.getBoundingClientRect().top ||
            e.clientY > e.currentTarget.getBoundingClientRect().bottom)
        )
          onClose();
      }}
    >
      <div className="modal-heading">
        <h2 id="dialog-title">{title}</h2>
        <button
          className="icon-button"
          aria-label="Close dialog"
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
const memoryIcons = {
  goal: Target,
  decisions: Bookmark,
  assumptions: FlaskConical,
  questions: CircleHelp,
};
export function MemoryPanel({
  memory,
  revision,
  onSave,
  onHandoff,
  className = "",
}: {
  memory: Memory;
  revision: number;
  onSave: (key: keyof Memory, value: string) => void;
  onHandoff: () => void;
  className?: string;
}) {
  const [editing, setEditing] = useState<keyof Memory | null>(null);
  const [draft, setDraft] = useState("");
  return (
    <aside className={`memory-panel ${className}`} aria-label="Project memory">
      <div className="panel-eyebrow">
        <Pin size={15} /> THE THREAD THAT STAYS
      </div>
      <div className="memory-heading">
        <h2>Project memory</h2>
        <span className="version">v{revision}</span>
      </div>
      <p className="muted intro">
        The important bits, ready for your next conversation.
      </p>
      {(Object.keys(memoryLabels) as (keyof Memory)[]).map((k) => {
        const Icon = memoryIcons[k];
        return (
          <section className={`memory-section memory-${k}`} key={k}>
            <div className="memory-label">
              <span>
                <Icon size={16} />
                {memoryLabels[k]}
              </span>
              {editing !== k && (
                <button
                  className="icon-button"
                  aria-label={`Edit ${memoryLabels[k].toLowerCase()}`}
                  onClick={() => {
                    setEditing(k);
                    setDraft(memory[k]);
                  }}
                >
                  {memory[k] ? <Pencil size={14} /> : <Plus size={16} />}
                </button>
              )}
            </div>
            {editing === k ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onSave(k, draft);
                  setEditing(null);
                }}
              >
                <textarea
                  autoFocus
                  aria-label={memoryLabels[k]}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  maxLength={10000}
                  rows={5}
                />
                <div className="button-row">
                  <button className="button small primary" type="submit">
                    <Check size={14} />
                    Save
                  </button>
                  <button
                    className="button small ghost"
                    type="button"
                    onClick={() => setEditing(null)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : memory[k] ? (
              <p className="memory-content">{memory[k]}</p>
            ) : (
              <button
                className="empty-memory"
                onClick={() => {
                  setEditing(k);
                  setDraft("");
                }}
              >
                {k === "goal"
                  ? "What are you working toward?"
                  : k === "decisions"
                    ? "What have you settled on?"
                    : k === "assumptions"
                      ? "What needs to be true?"
                      : "What is still unresolved?"}
              </button>
            )}
          </section>
        );
      })}
      <div className="memory-bottom">
        <span className="tiny">Your memory travels with your ideas.</span>
        <button className="button full" onClick={onHandoff}>
          Prepare a handoff
        </button>
      </div>
    </aside>
  );
}
