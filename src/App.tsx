import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import {
  Plus,
  MessageSquare,
  ListTodo,
  Settings2,
  Wifi,
  WifiOff,
  Download,
  Upload,
  ExternalLink,
  Sparkles,
  Send,
  Square,
  ShieldCheck,
  Cpu,
  Cloud,
  Copy,
  Check,
  X,
  BookOpen,
  ChevronDown,
  Menu,
  Lightbulb,
  Compass,
  Zap,
  MoreHorizontal,
  Play,
  RefreshCw,
  Trash2,
  FileText,
  CircleHelp,
  LoaderCircle,
  Pin,
  Pencil,
  CheckCircle2,
  Circle,
  AlertCircle,
  Laptop,
  LockKeyhole,
} from "lucide-react";
import { Brand, Modal, MemoryPanel, RichText } from "./components";
import {
  createProject,
  createTask,
  exampleProject,
  guidedResponse,
  handoff,
  importProjects,
  memoryLabels,
  snapshot,
  uid,
  type AppState,
  type Lens,
  type Memory,
  type Message,
  type Project,
  type Task,
} from "./domain";
import { download, loadState, saveState } from "./storage";
import {
  generateLocal,
  hasGPU,
  interruptLocal,
  isModelCached,
  loadModel,
  removeModel,
  LOCAL_MODELS,
  preferredModel,
} from "./ai";
import { runCloudTask } from "./cloud";

type Dialog =
  | "setup"
  | "handoff"
  | "new"
  | "task"
  | "help"
  | "data"
  | "delete"
  | null;
type ModelState = "idle" | "loading" | "ready" | "error";
const starters = [
  {
    icon: Lightbulb,
    title: "Find a fresh angle",
    text: "I have an idea for ",
    lens: "explore" as Lens,
    subtitle: "Give a rough idea some room.",
  },
  {
    icon: Compass,
    title: "Challenge an assumption",
    text: "Help me pressure-test this idea: ",
    lens: "challenge" as Lens,
    subtitle: "Look for the question that matters.",
  },
  {
    icon: Zap,
    title: "Make a small plan",
    text: "Help me turn this into a first experiment: ",
    lens: "plan" as Lens,
    subtitle: "Find a useful next step.",
  },
];
const sourceLabels = {
  note: "You",
  guided: "Guided worksheet",
  local: "On-device AI",
  cloud: "Online result",
};
const time = (date: number) =>
  new Date(date).toLocaleTimeString("en", {
    hour: "numeric",
    minute: "2-digit",
  });

export function App() {
  const [state, setState] = useState<AppState | null>(null);
  const stateRef = useRef<AppState | null>(null);
  const [bootError, setBootError] = useState("");
  const [storageError, setStorageError] = useState("");
  const [saved, setSaved] = useState(true);
  const [locked, setLocked] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [view, setView] = useState<"think" | "queue">("think");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [setupTab, setSetupTab] = useState<"local" | "cloud">("local");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [mobileMemory, setMobileMemory] = useState(false);
  const [toast, setToast] = useState("");
  const [input, setInput] = useState("");
  const [lens, setLens] = useState<Lens>("explore");
  const [mode, setMode] = useState<"guided" | "local">("guided");
  const [modelState, setModelState] = useState<ModelState>("idle");
  const [modelId, setModelId] = useState(preferredModel);
  const selectedModel = LOCAL_MODELS.find((m) => m.id === modelId)!;
  const [modelCached, setModelCached] = useState(false);
  const [gpu, setGpu] = useState<boolean | null>(null);
  const [progress, setProgress] = useState({ progress: 0, text: "" });
  const [modelError, setModelError] = useState("");
  const [generating, setGenerating] = useState(false);
  const [stream, setStream] = useState("");
  const [chatError, setChatError] = useState("");
  const [key, setKey] = useState(""); // Session memory only: never saved or exported.
  const keyRef = useRef("");
  keyRef.current = key;
  const [keyDraft, setKeyDraft] = useState("");
  const [cloudConsent, setCloudConsent] = useState(false);
  const [autoRun, setAutoRun] = useState(false);
  const [runningTask, setRunningTask] = useState<string | null>(null);
  const runningRef = useRef(false);
  const cloudAbort = useRef<AbortController | null>(null);
  const [projectName, setProjectName] = useState("");
  const [taskInstruction, setTaskInstruction] = useState("");
  const [expandedTask, setExpandedTask] = useState<string | null>(null);
  const [handoffTask, setHandoffTask] = useState<Task | null>(null);
  const [pinMessage, setPinMessage] = useState<Message | null>(null);
  const [pinKind, setPinKind] = useState<keyof Memory>("decisions");
  const [pinText, setPinText] = useState("");
  const [importError, setImportError] = useState("");
  const [installPrompt, setInstallPrompt] = useState<
    (Event & { prompt: () => Promise<void> }) | null
  >(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const saveSeq = useRef(0);
  const {
    offlineReady: [offlineReady],
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  useEffect(() => {
    let active = true;
    void loadState()
      .then((s) => {
        if (active) {
          stateRef.current = s;
          setState(s);
        }
      })
      .catch(() =>
        setBootError(
          "Your saved workspace could not be opened. Relay has not replaced it. Check site storage permissions, then reload.",
        ),
      );
    void hasGPU().then(setGpu);
    const on = () => setOnline(true);
    const off = () => {
      setOnline(false);
      cloudAbort.current?.abort("offline");
    };
    const install = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as Event & { prompt: () => Promise<void> });
    };
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    window.addEventListener("beforeinstallprompt", install);
    let release: (() => void) | undefined;
    if (navigator.locks)
      void navigator.locks.request(
        "relay-workspace-editor",
        { ifAvailable: true },
        (lock) => {
          if (!active) return;
          if (!lock) {
            setLocked(true);
            return;
          }
          return new Promise<void>((resolve) => {
            release = resolve;
          });
        },
      );
    return () => {
      active = false;
      release?.();
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      window.removeEventListener("beforeinstallprompt", install);
    };
  }, []);
  useEffect(() => {
    let active = true;
    setModelCached(false);
    void isModelCached(modelId).then((cached) => {
      if (active) setModelCached(cached);
    });
    return () => {
      active = false;
    };
  }, [modelId]);
  useEffect(() => {
    if (!state || locked) return;
    const seq = ++saveSeq.current;
    setSaved(false);
    void saveState(state)
      .then(() => {
        if (seq === saveSeq.current) {
          setSaved(true);
          setStorageError("");
        }
      })
      .catch(() =>
        setStorageError(
          "Changes could not be saved to this browser. Export a backup now to keep your work.",
        ),
      );
  }, [state, locked]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [
    state?.activeId,
    state?.projects.find((p) => p.id === state.activeId)?.messages.length,
    stream,
  ]);
  const update = useCallback((fn: (s: AppState) => AppState) => {
    if (!stateRef.current) return;
    const next = fn(stateRef.current);
    stateRef.current = next;
    setState(next);
  }, []);
  const updateProject = useCallback(
    (id: string, fn: (p: Project) => Project, contextChanged = false) => {
      update((s) => ({
        ...s,
        projects: s.projects.map((p) =>
          p.id === id
            ? {
                ...fn(p),
                revision: p.revision + (contextChanged ? 1 : 0),
                updatedAt: Date.now(),
              }
            : p,
        ),
      }));
    },
    [update],
  );
  const updateTask = useCallback(
    (projectId: string, taskId: string, patch: Partial<Task>) => {
      updateProject(projectId, (p) => ({
        ...p,
        tasks: p.tasks.map((t) => (t.id === taskId ? { ...t, ...patch } : t)),
      }));
    },
    [updateProject],
  );
  const runTask = useCallback(
    async (projectId: string, task: Task) => {
      if (runningRef.current || !navigator.onLine || !keyRef.current) return;
      runningRef.current = true;
      setRunningTask(task.id);
      const controller = new AbortController();
      cloudAbort.current = controller;
      const timeout = setTimeout(() => controller.abort("timeout"), 120_000);
      updateTask(projectId, task.id, { status: "running", error: "" });
      try {
        const result = await runCloudTask(
          task,
          keyRef.current,
          controller.signal,
        );
        updateTask(projectId, task.id, {
          status: "done",
          result: result.text,
          model: result.model,
          error: "",
        });
        setToast("Your online result is ready in the task queue.");
      } catch (error) {
        const isOffline = controller.signal.reason === "offline";
        updateTask(projectId, task.id, {
          status: isOffline ? "queued" : "failed",
          error: isOffline
            ? "Connection lost. The task is saved for later."
            : controller.signal.aborted
              ? controller.signal.reason === "timeout"
                ? "The free provider took too long. You can retry."
                : "Stopped. You can retry this task when ready."
              : error instanceof Error
                ? error.message
                : "Something went wrong. You can retry.",
        });
      } finally {
        clearTimeout(timeout);
        runningRef.current = false;
        setRunningTask(null);
        cloudAbort.current = null;
      }
    },
    [updateTask],
  );
  useEffect(() => {
    if (!autoRun || !online || !key || runningTask || !state || locked) return;
    for (const p of state.projects) {
      const next = p.tasks.find((t) => t.status === "queued");
      if (next) {
        void runTask(p.id, next);
        break;
      }
    }
  }, [autoRun, online, key, runningTask, state, locked, runTask]);

  if (locked)
    return (
      <main className="boot">
        <Brand />
        <h1>Your workspace is open in another tab.</h1>
        <p>
          Close the other Relay tab, then reload here to keep your edits in
          sync.
        </p>
        <button className="button primary" onClick={() => location.reload()}>
          Reload workspace
        </button>
      </main>
    );
  if (!state)
    return (
      <main className="boot">
        <Brand />
        {bootError ? (
          <>
            <h1>Let's protect your work.</h1>
            <p>{bootError}</p>
            <button className="button" onClick={() => location.reload()}>
              Reload
            </button>
          </>
        ) : (
          <>
            <LoaderCircle className="spin" />
            <p>Opening your thinking space…</p>
          </>
        )}
      </main>
    );
  const project = state.projects.find((p) => p.id === state.activeId)!;
  const queued = project.tasks.filter((t) => t.status === "queued").length;
  const selectProject = (id: string) => {
    if (generating) return;
    update((s) => ({ ...s, activeId: id }));
    setView("think");
    setInput("");
    setChatError("");
    setSidebarOpen(false);
  };
  const addProject = (p: Project) => {
    update((s) => ({ ...s, activeId: p.id, projects: [...s.projects, p] }));
    setView("think");
    setDialog(null);
    setInput("");
    setSidebarOpen(false);
  };
  const openSetup = (tab: "local" | "cloud" = "local") => {
    setSetupTab(tab);
    setDialog("setup");
  };
  const openHandoff = (task: Task | null = null) => {
    setHandoffTask(task);
    setDialog("handoff");
  };
  const persistMemory = (kind: keyof Memory, value: string) => {
    updateProject(
      project.id,
      (p) => ({ ...p, memory: { ...p.memory, [kind]: value.trim() } }),
      true,
    );
    setToast("Project memory updated.");
  };
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setToast("Copied to clipboard.");
    } catch {
      setToast("Clipboard unavailable. Use Download instead.");
    }
  };
  const exportBackup = () => {
    download(
      "relay-workspace.json",
      JSON.stringify(stateRef.current, null, 2),
      "application/json",
    );
    setToast("Workspace backup downloaded.");
  };
  const startModel = async () => {
    if (modelState === "loading") return;
    setModelState("loading");
    setModelError("");
    setProgress({ progress: 0, text: "Preparing your local model…" });
    try {
      await navigator.storage?.persist?.();
      await loadModel(setProgress, modelId);
      setModelState("ready");
      setMode("local");
      setModelCached(true);
      setToast("Local AI is ready. Your prompts stay on this device.");
    } catch (e) {
      setModelState("error");
      setModelError(
        e instanceof Error ? e.message : "The model could not be loaded.",
      );
    }
  };
  const send = async (event?: FormEvent, noteOnly = false) => {
    event?.preventDefault();
    const content = input.trim();
    if (!content || generating) return;
    const message: Message = {
      id: uid(),
      role: "user",
      content,
      source: "note",
      createdAt: Date.now(),
    };
    const captured = { ...project, messages: [...project.messages, message] };
    updateProject(
      project.id,
      (p) => ({
        ...p,
        title:
          p.messages.length === 0 &&
          ["My first idea", "Untitled idea"].includes(p.title)
            ? content.slice(0, 45) + (content.length > 45 ? "…" : "")
            : p.title,
        messages: [...p.messages, message],
      }),
      true,
    );
    setInput("");
    setChatError("");
    if (noteOnly) {
      setToast("Thought saved.");
      return;
    }
    if (mode === "guided") {
      updateProject(
        project.id,
        (p) => ({
          ...p,
          messages: [
            ...p.messages,
            {
              id: uid(),
              role: "assistant",
              content: guidedResponse(content, lens),
              source: "guided",
              createdAt: Date.now(),
            },
          ],
        }),
        true,
      );
      return;
    }
    if (modelState !== "ready") {
      setChatError(
        "Your thought is saved. Load local AI, then send another message to continue.",
      );
      openSetup();
      return;
    }
    setGenerating(true);
    setStream("");
    try {
      const result = await generateLocal(captured, lens, setStream);
      if (result.trim())
        updateProject(
          project.id,
          (p) => ({
            ...p,
            messages: [
              ...p.messages,
              {
                id: uid(),
                role: "assistant",
                content: result,
                source: "local",
                createdAt: Date.now(),
              },
            ],
          }),
          true,
        );
      else
        setChatError(
          "No response was produced. Your thought is saved; try a shorter prompt.",
        );
    } catch (e) {
      setChatError(
        `Your thought is saved. ${e instanceof Error ? e.message : "The local model stopped. Try reloading it."}`,
      );
    } finally {
      setGenerating(false);
      setStream("");
    }
  };
  const handoffText = handoffTask
    ? handoff(handoffTask.snapshot, handoffTask.instruction)
    : handoff(snapshot(project));

  return (
    <div className="app-shell">
      <a className="skip-link" href="#workspace">
        Skip to workspace
      </a>
      {sidebarOpen && (
        <button
          className="sidebar-scrim"
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="brand-row">
          <Brand />
          <span className="beta-tag">BETA</span>
          <button
            className="icon-button mobile-only"
            aria-label="Close navigation"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={20} />
          </button>
        </div>
        <button
          className="new-project"
          disabled={generating}
          onClick={() => {
            setProjectName("");
            setDialog("new");
          }}
        >
          <Plus size={18} />
          New project<span className="keycap">＋</span>
        </button>
        <nav aria-label="Workspace views">
          <button
            className={`nav-item ${view === "think" ? "active" : ""}`}
            onClick={() => {
              setView("think");
              setSidebarOpen(false);
            }}
          >
            <MessageSquare size={18} />
            Thinking space
          </button>
          <button
            className={`nav-item ${view === "queue" ? "active" : ""}`}
            onClick={() => {
              setView("queue");
              setSidebarOpen(false);
            }}
          >
            <ListTodo size={18} />
            Task queue{queued > 0 && <span className="count">{queued}</span>}
          </button>
        </nav>
        <div className="project-list-heading">
          <span>YOUR PROJECTS</span>
          <span>{state.projects.length}</span>
        </div>
        <div className="project-list">
          {[...state.projects]
            .sort((a, b) => b.updatedAt - a.updatedAt)
            .map((p) => (
              <button
                key={p.id}
                disabled={generating}
                className={`project-item ${p.id === project.id ? "selected" : ""}`}
                onClick={() => selectProject(p.id)}
              >
                <span className="project-symbol">
                  {p.title.charAt(0).toUpperCase()}
                </span>
                <span>{p.title}</span>
                {p.id === project.id && <span className="selected-dot" />}
              </button>
            ))}
        </div>
        <div className="sidebar-bottom">
          <button className="device-card" onClick={() => openSetup()}>
            <span className="device-icon">
              <Cpu size={19} />
            </span>
            <span>
              <strong>
                {modelState === "ready"
                  ? "Local AI is ready"
                  : modelState === "loading"
                    ? "Preparing local AI"
                    : modelCached
                      ? "Model downloaded"
                      : "Your own little AI"}
              </strong>
              <small>
                {modelState === "ready"
                  ? "Thinking on your device"
                  : "Private. Portable. Yours."}
              </small>
            </span>
            <Settings2 size={16} />
          </button>
          <div className="sidebar-links">
            <button onClick={() => setDialog("help")}>
              <CircleHelp size={16} />
              How Relay works
            </button>
            <button onClick={() => setDialog("data")}>
              <Download size={16} />
              Your data
            </button>
          </div>
          <a
            className="source-link"
            href="https://github.com/Jameslovecs/relay-offline"
            target="_blank"
            rel="noopener noreferrer"
          >
            Free & open source
            <ExternalLink size={12} />
          </a>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <button
            className="icon-button mobile-only"
            aria-label="Open navigation"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu size={21} />
          </button>
          <div className="breadcrumb">
            <span>Workspace</span>
            <span className="slash">/</span>
            <span className="current-project" title={project.title}>
              {project.title}
            </span>
          </div>
          <div className="top-actions">
            <span className="save-status" title="Saved only in this browser">
              {saved ? (
                <Check size={13} />
              ) : (
                <LoaderCircle className="spin" size={13} />
              )}
              <span>{saved ? "Saved on device" : "Saving…"}</span>
            </span>
            <span className={`connection ${online ? "" : "offline"}`}>
              {online ? <Wifi size={15} /> : <WifiOff size={15} />}
              <span>{online ? "Online" : "Offline"}</span>
            </span>
            <button
              className="icon-button"
              aria-label="Project options"
              onClick={() => setDialog("data")}
            >
              <MoreHorizontal size={21} />
            </button>
          </div>
        </header>
        {storageError && (
          <div className="alert error">
            <AlertCircle size={18} />
            <span>{storageError}</span>
            <button onClick={exportBackup}>Export backup</button>
          </div>
        )}
        {needRefresh && (
          <div className="alert">
            <span>A new version of Relay is ready.</span>
            <button
              disabled={generating || !!runningTask || !saved}
              onClick={() => void updateServiceWorker(true)}
            >
              Save & update
            </button>
          </div>
        )}
        {!online && (
          <div className="offline-banner">
            <WifiOff size={15} />
            {modelState === "ready"
              ? "You’re offline. Your local AI and saved ideas are right here."
              : modelCached
                ? "You’re offline. Load your downloaded model in AI settings to keep thinking."
                : "You’re offline. Capture thoughts and use guided worksheets. Download local AI when you’re connected."}
          </div>
        )}
        <div
          className={`workspace-layout ${view === "queue" ? "queue-layout" : ""}`}
        >
          <main id="workspace" className="workspace">
            <div className="workspace-heading">
              <div>
                <div className="eyebrow">
                  {view === "think"
                    ? "A LITTLE SPACE TO THINK BIG"
                    : "FROM A THOUGHT TO A NEXT STEP"}
                </div>
                <h1>
                  {view === "think" ? "Thinking space" : "Your task queue"}
                  <span className="heading-dot">.</span>
                </h1>
              </div>
              <div className="heading-actions">
                {view === "think" ? (
                  <>
                    <button
                      className="button subtle memory-toggle"
                      onClick={() => setMobileMemory(true)}
                    >
                      <BookOpen size={16} />
                      Memory
                    </button>
                    <button
                      className="button subtle"
                      onClick={() => openHandoff()}
                    >
                      <Upload size={16} />
                      <span>Hand off</span>
                    </button>
                  </>
                ) : (
                  <button
                    className="button primary"
                    onClick={() => {
                      setTaskInstruction("");
                      setDialog("task");
                    }}
                  >
                    <Plus size={16} />
                    Add task
                  </button>
                )}
              </div>
            </div>
            {view === "think" ? (
              <>
                {project.messages.length === 0 ? (
                  <div className="welcome">
                    <div className="welcome-art" aria-hidden="true">
                      <div className="art-orbit orbit-one" />
                      <div className="art-orbit orbit-two" />
                      <div className="art-orbit orbit-three" />
                      <span className="art-spark a">✦</span>
                      <span className="art-spark b">✧</span>
                      <div className="idea-paper">
                        <span className="paper-dot" />
                        <span className="paper-line" />
                        <span className="paper-line short" />
                        <span className="paper-line" />
                        <div className="paper-doodle">
                          <svg viewBox="0 0 120 65">
                            <path d="M8 52C23 5 38 8 35 39s27 15 31-12 19-16 17 5 22 18 30-17" />
                          </svg>
                        </div>
                        <span className="paper-caption">
                          a thought worth keeping
                        </span>
                      </div>
                      <span className="art-badge">
                        <Lightbulb size={19} />
                      </span>
                    </div>
                    <div className="welcome-copy">
                      <span className="mini-label">
                        THINK OFFLINE. PICK UP ANYWHERE.
                      </span>
                      <h2>
                        Good ideas don’t
                        <br />
                        wait for Wi-Fi.
                      </h2>
                      <p>
                        A quiet place to untangle a thought. Keep the context,
                        <br className="desktop-break" /> find your next step,
                        and carry it with you.
                      </p>
                    </div>
                    <div className="starter-grid">
                      {starters.map((s) => (
                        <button
                          className={`starter starter-${s.lens}`}
                          key={s.lens}
                          onClick={() => {
                            setInput(s.text);
                            setLens(s.lens);
                            inputRef.current?.focus();
                          }}
                        >
                          <s.icon size={20} />
                          <strong>{s.title}</strong>
                          <span>{s.subtitle}</span>
                        </button>
                      ))}
                    </div>
                    <button
                      className="example-link"
                      disabled={generating}
                      onClick={() => addProject(exampleProject())}
                    >
                      Just looking? Explore a sample project
                      <ExternalLink size={13} />
                    </button>
                  </div>
                ) : (
                  <div
                    className="conversation"
                    role="log"
                    aria-label="Conversation"
                  >
                    <div className="conversation-start">
                      <span />
                      <span>YOUR IDEAS START HERE</span>
                      <span />
                    </div>
                    {project.messages.map((m) => (
                      <article key={m.id} className={`message ${m.role}`}>
                        <div className={`avatar ${m.source}`}>
                          {m.role === "user" ? "You" : <Brand small />}
                        </div>
                        <div className="message-body">
                          <div className="message-meta">
                            <strong>{sourceLabels[m.source]}</strong>
                            <time>{time(m.createdAt)}</time>
                            {m.source === "local" && (
                              <span className="local-label">
                                <LockKeyhole size={11} />
                                Local
                              </span>
                            )}
                          </div>
                          <RichText>{m.content}</RichText>
                          <div className="message-tools">
                            <button
                              onClick={() => {
                                setPinMessage(m);
                                setPinText(m.content);
                              }}
                            >
                              <Pin size={13} />
                              Save to memory
                            </button>
                            <button
                              aria-label="Copy message"
                              onClick={() => void copy(m.content)}
                            >
                              <Copy size={13} />
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                    {generating && (
                      <article className="message assistant">
                        <div className="avatar">
                          <Brand small />
                        </div>
                        <div className="message-body">
                          <div className="message-meta">
                            <strong>On-device AI</strong>
                            <span className="thinking">
                              <LoaderCircle size={13} className="spin" />
                              Thinking locally
                            </span>
                          </div>
                          {stream ? (
                            <RichText>{stream}</RichText>
                          ) : (
                            <div className="thinking-dots">
                              <span />
                              <span />
                              <span />
                            </div>
                          )}
                        </div>
                      </article>
                    )}
                    <div ref={endRef} />
                  </div>
                )}
                <div className="composer-area">
                  {chatError && (
                    <div className="alert error" role="alert">
                      {chatError}
                    </div>
                  )}
                  {modelState !== "ready" && (
                    <div className="model-nudge">
                      <span>
                        <Cpu size={15} />
                        {modelState === "loading"
                          ? "Your local model is downloading. Keep capturing ideas."
                          : "Want a thinking partner, even offline?"}
                      </span>
                      <button onClick={() => openSetup()}>
                        {modelState === "loading"
                          ? `${Math.round(progress.progress * 100)}% · View progress`
                          : modelCached
                            ? "Load local AI"
                            : "Set up local AI"}
                      </button>
                    </div>
                  )}
                  <form className="composer" onSubmit={send}>
                    <label htmlFor="thought" className="sr-only">
                      Your thought
                    </label>
                    <textarea
                      id="thought"
                      ref={inputRef}
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      maxLength={12000}
                      placeholder="Start with a messy thought. We’ll take it from there."
                      rows={3}
                      onKeyDown={(e) => {
                        if (
                          e.key === "Enter" &&
                          !e.shiftKey &&
                          !e.nativeEvent.isComposing
                        ) {
                          e.preventDefault();
                          void send();
                        }
                      }}
                    />
                    <div className="composer-toolbar">
                      <div className="composer-selects">
                        <label className="select-wrap">
                          <span className="sr-only">Response mode</span>
                          {mode === "local" ? (
                            <Cpu size={14} />
                          ) : (
                            <Sparkles size={14} />
                          )}
                          <select
                            value={mode}
                            onChange={(e) => {
                              const m = e.target.value as "local" | "guided";
                              if (m === "local" && modelState !== "ready") {
                                openSetup();
                                return;
                              }
                              setMode(m);
                            }}
                          >
                            <option value="guided">Guided mode</option>
                            <option value="local">
                              Local AI
                              {modelState !== "ready" ? " · Set up" : ""}
                            </option>
                          </select>
                          <ChevronDown size={12} />
                        </label>
                        <label className="select-wrap lens-select">
                          <span className="sr-only">Thinking lens</span>
                          <select
                            value={lens}
                            onChange={(e) => setLens(e.target.value as Lens)}
                          >
                            <option value="explore">Explore</option>
                            <option value="challenge">Challenge</option>
                            <option value="plan">Make a plan</option>
                          </select>
                          <ChevronDown size={12} />
                        </label>
                      </div>
                      <div className="button-row">
                        <button
                          className="save-note"
                          type="button"
                          disabled={!input.trim() || generating}
                          onClick={() => void send(undefined, true)}
                          title="Save without a response"
                        >
                          Just save
                        </button>
                        {generating ? (
                          <button
                            className="send-button"
                            type="button"
                            aria-label="Stop generating"
                            onClick={interruptLocal}
                          >
                            <Square size={17} />
                          </button>
                        ) : (
                          <button
                            className="send-button"
                            type="submit"
                            aria-label="Send thought"
                            disabled={!input.trim()}
                          >
                            <Send size={18} />
                          </button>
                        )}
                      </div>
                    </div>
                  </form>
                  <div className="composer-footer">
                    <span>
                      <ShieldCheck size={13} />
                      {mode === "local"
                        ? "AI runs on your device. No account. No API bill."
                        : "Guided mode uses worksheets, not AI. Your notes stay here."}
                    </span>
                    <span className="enter-hint">
                      Shift + Enter for a new line
                    </span>
                  </div>
                </div>
              </>
            ) : (
              <div className="queue-content">
                <div className="queue-intro">
                  <div className="queue-icon">
                    <Cloud size={24} />
                  </div>
                  <div>
                    <h2>Give your next session a head start.</h2>
                    <p>
                      Queue a writing or planning task with a snapshot of your
                      context. Run it with a free online model, or take the
                      handoff to any AI chat.
                    </p>
                  </div>
                </div>
                <div className="queue-connection">
                  <span>
                    <span className={`status-dot ${key ? "green" : ""}`} />
                    {key
                      ? "Free online model connected"
                      : "Online model not connected"}
                  </span>
                  <button
                    className="text-button"
                    onClick={() => openSetup("cloud")}
                  >
                    {key ? "Manage connection" : "Connect free model"}
                  </button>
                </div>
                {key && (
                  <label className="check-label auto-run">
                    <input
                      type="checkbox"
                      checked={autoRun}
                      onChange={(e) => setAutoRun(e.target.checked)}
                    />
                    Run queued tasks automatically when online
                    <span>
                      While this tab stays open. Sends each saved snapshot to
                      OpenRouter.
                    </span>
                  </label>
                )}
                {!project.tasks.length ? (
                  <div className="queue-empty">
                    <div className="empty-queue-icon">
                      <ListTodo size={32} />
                    </div>
                    <h3>A place for “I’ll do this next.”</h3>
                    <p>
                      Write down the task now. Your project context
                      <br />
                      will be ready when you are.
                    </p>
                    <div className="task-presets">
                      {[
                        "Draft a one-page project brief",
                        "Design a small validation experiment",
                        "Write a seven-day action plan",
                      ].map((t) => (
                        <button
                          key={t}
                          className="button"
                          onClick={() => {
                            setTaskInstruction(t);
                            setDialog("task");
                          }}
                        >
                          <Plus size={14} />
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="task-list">
                    {[...project.tasks].reverse().map((task) => (
                      <article
                        className={`task-card ${task.status}`}
                        key={task.id}
                      >
                        <div className="task-top">
                          <span className={`task-status ${task.status}`}>
                            {task.status === "done" ? (
                              <CheckCircle2 size={14} />
                            ) : task.status === "running" ? (
                              <LoaderCircle className="spin" size={14} />
                            ) : task.status === "failed" ? (
                              <AlertCircle size={14} />
                            ) : (
                              <Circle size={14} />
                            )}{" "}
                            {task.status === "queued"
                              ? "Ready when you are"
                              : task.status === "done"
                                ? "Completed"
                                : task.status === "running"
                                  ? "Working online"
                                  : "Needs attention"}
                          </span>
                          <span className="tiny">
                            Context v{task.snapshot.revision}
                          </span>
                        </div>
                        <h3>{task.instruction}</h3>
                        {task.snapshot.revision !== project.revision && (
                          <p className="snapshot-note">
                            Your project has changed. This task keeps its
                            original context.
                          </p>
                        )}
                        {task.error && (
                          <p className="task-error">{task.error}</p>
                        )}
                        <div className="task-actions">
                          {task.status === "running" ? (
                            <button
                              className="button small"
                              onClick={() => cloudAbort.current?.abort("user")}
                            >
                              <Square size={13} />
                              Stop
                            </button>
                          ) : task.status !== "done" ? (
                            <button
                              className="button small primary"
                              disabled={!!runningTask || !online}
                              onClick={() =>
                                key
                                  ? void runTask(project.id, task)
                                  : openSetup("cloud")
                              }
                            >
                              {task.status === "failed" ? (
                                <RefreshCw size={14} />
                              ) : (
                                <Play size={14} />
                              )}{" "}
                              {key ? "Run online" : "Connect to run"}
                            </button>
                          ) : (
                            <button
                              className="button small primary"
                              onClick={() =>
                                setExpandedTask(
                                  expandedTask === task.id ? null : task.id,
                                )
                              }
                            >
                              <FileText size={14} />
                              {expandedTask === task.id
                                ? "Hide result"
                                : "View result"}
                            </button>
                          )}
                          <button
                            className="button small ghost"
                            onClick={() => openHandoff(task)}
                          >
                            <Upload size={14} />
                            Handoff
                          </button>
                          {task.status !== "running" && (
                            <button
                              className="icon-button delete-task"
                              aria-label="Remove task"
                              onClick={() =>
                                updateProject(project.id, (p) => ({
                                  ...p,
                                  tasks: p.tasks.filter(
                                    (t) => t.id !== task.id,
                                  ),
                                }))
                              }
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                        {expandedTask === task.id && task.result && (
                          <div className="task-result">
                            <div className="tiny">
                              Generated by {task.model || "free online model"}.
                              Review before using.
                            </div>
                            <RichText>{task.result}</RichText>
                            <div className="button-row">
                              <button
                                className="button small"
                                onClick={() => void copy(task.result)}
                              >
                                <Copy size={14} />
                                Copy result
                              </button>
                              <button
                                className="button small"
                                onClick={() => {
                                  updateProject(
                                    project.id,
                                    (p) => ({
                                      ...p,
                                      messages: [
                                        ...p.messages,
                                        {
                                          id: uid(),
                                          role: "assistant",
                                          source: "cloud",
                                          content: `## ${task.instruction}\n\n${task.result}\n\n*Based on context v${task.snapshot.revision}.*`,
                                          createdAt: Date.now(),
                                        },
                                      ],
                                    }),
                                    true,
                                  );
                                  setView("think");
                                }}
                              >
                                <MessageSquare size={14} />
                                Bring into conversation
                              </button>
                            </div>
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                )}
                <p className="queue-footnote">
                  <LockKeyhole size={14} />
                  No background server. Tasks wait safely on this device when
                  you close Relay. Free model quotas apply.
                </p>
              </div>
            )}
          </main>
          <MemoryPanel
            key={project.id}
            memory={project.memory}
            revision={project.revision}
            onSave={persistMemory}
            onHandoff={() => openHandoff()}
          />
        </div>
      </div>

      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 size={17} />
          {toast}
        </div>
      )}
      {mobileMemory && (
        <Modal title="Project memory" onClose={() => setMobileMemory(false)}>
          <MemoryPanel
            key={project.id}
            className="modal-memory"
            memory={project.memory}
            revision={project.revision}
            onSave={persistMemory}
            onHandoff={() => {
              setMobileMemory(false);
              openHandoff();
            }}
          />
        </Modal>
      )}
      {pinMessage && (
        <Modal
          title="Keep the important bit"
          onClose={() => setPinMessage(null)}
        >
          <p className="muted">
            Edit this into a useful note. It will be added to your project
            memory.
          </p>
          <label className="field">
            Save under
            <select
              value={pinKind}
              onChange={(e) => setPinKind(e.target.value as keyof Memory)}
            >
              {Object.entries(memoryLabels).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Memory note
            <textarea
              value={pinText}
              onChange={(e) => setPinText(e.target.value)}
              rows={6}
              maxLength={10000}
            />
          </label>
          <button
            className="button primary full"
            disabled={!pinText.trim()}
            onClick={() => {
              persistMemory(
                pinKind,
                [project.memory[pinKind], pinText.trim()]
                  .filter(Boolean)
                  .join("\n\n")
                  .slice(0, 10000),
              );
              setPinMessage(null);
            }}
          >
            <Pin size={16} />
            Save to memory
          </button>
        </Modal>
      )}
      {dialog === "new" && (
        <Modal title="Give your idea a space" onClose={() => setDialog(null)}>
          <p className="muted">A rough name is a perfectly good start.</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (projectName.trim())
                addProject(createProject(projectName.trim()));
            }}
          >
            <label className="field">
              Project name
              <input
                autoFocus
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                maxLength={120}
                placeholder="My next good idea"
                required
              />
            </label>
            <button className="button primary full" type="submit">
              <Plus size={16} />
              Create project
            </button>
          </form>
        </Modal>
      )}
      {dialog === "task" && (
        <Modal
          title="A task for your future self"
          onClose={() => setDialog(null)}
        >
          <p className="muted">
            Relay will attach the current conversation and project memory (v
            {project.revision}). Later edits won’t change this snapshot.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!taskInstruction.trim()) return;
              updateProject(project.id, (p) => ({
                ...p,
                tasks: [...p.tasks, createTask(p, taskInstruction)],
              }));
              setDialog(null);
              setToast("Task queued with a snapshot of your context.");
            }}
          >
            <label className="field">
              What should the online model work on?
              <textarea
                autoFocus
                value={taskInstruction}
                onChange={(e) => setTaskInstruction(e.target.value)}
                rows={5}
                maxLength={4000}
                placeholder="Draft a project brief with the audience, problem, first experiment, and success criteria."
                required
              />
            </label>
            <div className="note-box">
              <FileText size={18} />
              <span>
                Best for drafts, plans, and analysis. The online model does not
                browse websites or execute code.
              </span>
            </div>
            <button className="button primary full" type="submit">
              <ListTodo size={16} />
              Add to queue
            </button>
          </form>
        </Modal>
      )}
      {dialog === "handoff" && (
        <Modal
          title="Take the thread with you"
          onClose={() => setDialog(null)}
          wide
        >
          <p className="muted">
            Your{" "}
            {handoffTask
              ? "saved task snapshot"
              : "current project memory and conversation"}
            , packaged for any AI chat. Review it, then copy or download.
            Nothing is sent automatically.
          </p>
          <textarea
            className="handoff-preview"
            aria-label="Handoff preview"
            value={handoffText}
            readOnly
            rows={15}
          />
          <div className="button-row wrap">
            <button
              className="button primary"
              onClick={() => void copy(handoffText)}
            >
              <Copy size={16} />
              Copy handoff
            </button>
            <button
              className="button"
              onClick={() => download("relay-handoff.md", handoffText)}
            >
              <Download size={16} />
              Download Markdown
            </button>
            <a
              className="button ghost"
              href="https://chatgpt.com/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Open ChatGPT
              <ExternalLink size={14} />
            </a>
          </div>
          <p className="tiny">
            Paste the handoff into your preferred chat to continue. Relay does
            not access your ChatGPT account.
          </p>
        </Modal>
      )}
      {dialog === "setup" && (
        <Modal title="Your thinking toolkit" onClose={() => setDialog(null)}>
          <div className="modal-tabs" role="tablist">
            <button
              role="tab"
              aria-selected={setupTab === "local"}
              className={setupTab === "local" ? "active" : ""}
              onClick={() => setSetupTab("local")}
            >
              <Cpu size={17} />
              Offline AI
            </button>
            <button
              role="tab"
              aria-selected={setupTab === "cloud"}
              className={setupTab === "cloud" ? "active" : ""}
              onClick={() => setSetupTab("cloud")}
            >
              <Cloud size={17} />
              Online continuation
            </button>
          </div>
          {setupTab === "local" ? (
            <div className="setup-content">
              <div className="setup-hero">
                <div className="setup-icon">
                  <Cpu size={29} />
                </div>
                <h3>A small model. A little more freedom.</h3>
                <p>
                  Download once while connected. Then brainstorm on your device,
                  even without Wi-Fi.
                </p>
              </div>
              <label className="field">
                Local model
                <select
                  aria-label="Local model"
                  value={modelId}
                  disabled={modelState === "loading" || generating}
                  onChange={(e) => {
                    setModelId(e.target.value);
                    setModelState("idle");
                    setMode("guided");
                    setModelError("");
                    try {
                      localStorage.setItem(
                        "relay-model-preference",
                        e.target.value,
                      );
                    } catch {
                      /* Nonessential preference; project storage has its own error handling. */
                    }
                  }}
                >
                  {LOCAL_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} · {m.download}
                    </option>
                  ))}
                </select>
              </label>
              <div className="model-spec">
                <div>
                  <strong>{selectedModel.name}</strong>
                  <span>{selectedModel.detail}</span>
                </div>
                <span className="pill">FREE</span>
              </div>
              <ul className="setup-facts">
                <li>
                  <Download size={16} />
                  <span>
                    About {selectedModel.download} to download; allow{" "}
                    {selectedModel.storage} of free storage.
                  </span>
                </li>
                <li>
                  <Laptop size={16} />
                  <span>
                    Requires a WebGPU-capable browser and device. Desktop Chrome
                    or Edge recommended.
                  </span>
                </li>
                <li>
                  <ShieldCheck size={16} />
                  <span>
                    Prompts stay on this device. Model files come from Hugging
                    Face and MLC’s GitHub hosting.
                  </span>
                </li>
              </ul>
              <div className="readiness">
                <span>
                  {offlineReady || navigator.serviceWorker?.controller ? (
                    <CheckCircle2 size={16} />
                  ) : (
                    <Circle size={16} />
                  )}
                  App{" "}
                  {offlineReady || navigator.serviceWorker?.controller
                    ? "cached for offline use"
                    : "preparing offline cache"}
                </span>
                <span>
                  {modelCached ? (
                    <CheckCircle2 size={16} />
                  ) : (
                    <Circle size={16} />
                  )}
                  Model {modelCached ? "downloaded" : "not downloaded yet"}
                </span>
              </div>
              {gpu === false && (
                <div className="alert error">
                  WebGPU isn’t available here. Try desktop Chrome or Edge with
                  graphics acceleration enabled. Guided mode and all note-taking
                  features still work.
                </div>
              )}
              {modelState === "loading" && (
                <div className="download-progress" role="status">
                  <div className="progress-label">
                    <span>
                      <LoaderCircle size={15} className="spin" />
                      Preparing local AI
                    </span>
                    <strong>{Math.round(progress.progress * 100)}%</strong>
                  </div>
                  <progress max={1} value={progress.progress} />
                  <p>{progress.text}</p>
                  <span className="tiny">
                    Keep this tab open. You can close this dialog and keep
                    taking notes.
                  </span>
                </div>
              )}
              {modelError && (
                <div className="alert error">
                  <span>
                    Could not load the model. Check your connection, storage,
                    and WebGPU support, then retry.
                    <details>
                      <summary>Technical details</summary>
                      {modelError}
                    </details>
                  </span>
                </div>
              )}
              <button
                className="button primary full"
                disabled={
                  gpu !== true ||
                  modelState === "loading" ||
                  modelState === "ready"
                }
                onClick={() => void startModel()}
              >
                {modelState === "ready" ? (
                  <CheckCircle2 size={17} />
                ) : (
                  <Download size={17} />
                )}{" "}
                {modelState === "ready"
                  ? "Local AI is ready"
                  : modelState === "loading"
                    ? "Preparing your model…"
                    : modelCached
                      ? "Load downloaded model"
                      : "Download & enable local AI"}
              </button>
              {(modelCached || modelState === "error") &&
                modelState !== "loading" && (
                  <button
                    className="text-button remove-model"
                    disabled={generating}
                    onClick={async () => {
                      try {
                        await removeModel(modelId);
                        setModelCached(false);
                        setModelState("idle");
                        setMode("guided");
                        setToast("Model removed. Your projects are untouched.");
                      } catch {
                        setToast("Could not remove model cache. Try again.");
                      }
                    }}
                  >
                    Remove downloaded model
                  </button>
                )}
              <p className="tiny setup-disclaimer">
                Small models can be wrong and may miss context. Relay sends
                recent messages and a compact memory to local AI; the full
                conversation remains saved. Browser storage may be cleared under
                disk pressure. Test offline before a trip and export backups.
              </p>
            </div>
          ) : (
            <div className="setup-content">
              <div className="setup-hero">
                <div className="setup-icon cloud">
                  <Cloud size={29} />
                </div>
                <h3>Pick up where you left off.</h3>
                <p>
                  Run queued writing and planning tasks with OpenRouter’s free
                  model router.
                </p>
              </div>
              <div className="note-box">
                <ShieldCheck size={20} />
                <span>
                  Free models only. Relay has no paid fallback. Availability and
                  daily limits depend on OpenRouter.
                </span>
              </div>
              {key ? (
                <div className="connected-card">
                  <CheckCircle2 size={24} />
                  <strong>Connected for this session</strong>
                  <p>
                    Your key is held in this tab’s memory. Closing or refreshing
                    clears it.
                  </p>
                  <button
                    className="button"
                    onClick={() => {
                      cloudAbort.current?.abort("disconnect");
                      setAutoRun(false);
                      setKey("");
                      setKeyDraft("");
                      setCloudConsent(false);
                    }}
                  >
                    Disconnect
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (keyDraft.trim() && cloudConsent) {
                      setKey(keyDraft.trim());
                      setKeyDraft("");
                      setToast(
                        "Connected for this session. Run a task from the queue.",
                      );
                    }
                  }}
                >
                  <label className="field">
                    OpenRouter API key
                    <input
                      type="password"
                      autoComplete="off"
                      spellCheck={false}
                      value={keyDraft}
                      onChange={(e) => setKeyDraft(e.target.value)}
                      placeholder="Paste your own key"
                      required
                    />
                  </label>
                  <a
                    className="inline-link"
                    href="https://openrouter.ai/settings/keys"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Get an OpenRouter key
                    <ExternalLink size={13} />
                  </a>
                  <label className="check-label consent">
                    <input
                      type="checkbox"
                      checked={cloudConsent}
                      onChange={(e) => setCloudConsent(e.target.checked)}
                      required
                    />
                    <span>
                      When I run a task, send its saved conversation and memory
                      to OpenRouter and its selected model provider. Their data
                      policies apply.
                    </span>
                  </label>
                  <button
                    className="button primary full"
                    type="submit"
                    disabled={!keyDraft.trim() || !cloudConsent}
                  >
                    Connect for this session
                  </button>
                </form>
              )}
              <div className="divider" />
              <p className="muted">
                Prefer your existing AI chat? Copy a handoff for free. No API
                key needed.
              </p>
              <button className="button full" onClick={() => openHandoff()}>
                <Copy size={16} />
                Prepare a handoff
              </button>
              <p className="tiny setup-disclaimer">
                The queue runs while this tab is open. It resumes after a
                connection loss only if automatic running is enabled. No server
                runs tasks after you close the app.
              </p>
            </div>
          )}
        </Modal>
      )}
      {dialog === "data" && (
        <Modal title="Your project. Your data." onClose={() => setDialog(null)}>
          <p className="muted">
            Projects live in this browser on this device. They are not synced to
            an account. Export a backup before clearing browser data or
            switching devices.
          </p>
          <label className="field">
            Project name
            <input
              value={project.title}
              maxLength={120}
              onChange={(e) => {
                if (e.target.value.trim())
                  updateProject(
                    project.id,
                    (p) => ({ ...p, title: e.target.value }),
                    true,
                  );
              }}
            />
          </label>
          <div className="data-actions">
            <button className="button" onClick={exportBackup}>
              <Download size={17} />
              Export all projects (.json)
            </button>
            <button
              className="button"
              onClick={() => {
                setImportError("");
                importRef.current?.click();
              }}
              disabled={generating}
            >
              <Upload size={17} />
              Import a backup
            </button>
            <button
              className="button"
              onClick={() =>
                download("relay-project.md", handoff(snapshot(project)))
              }
            >
              <FileText size={17} />
              Export this project (.md)
            </button>
          </div>
          <input
            ref={importRef}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            aria-label="Import backup file"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              try {
                if (file.size > 10_000_000)
                  throw new Error("Backups must be smaller than 10 MB.");
                const imported = importProjects(await file.text());
                update((s) => ({
                  ...s,
                  projects: [...s.projects, ...imported],
                  activeId: imported[0].id,
                }));
                setToast(
                  `Imported ${imported.length} project${imported.length === 1 ? "" : "s"}. Existing projects were kept.`,
                );
                setDialog(null);
              } catch (err) {
                setImportError(
                  err instanceof Error && err.message.includes("MB")
                    ? err.message
                    : "That file is not a valid Relay backup. Your existing projects have not changed.",
                );
              } finally {
                e.target.value = "";
              }
            }}
          />
          {importError && (
            <p className="task-error" role="alert">
              {importError}
            </p>
          )}
          <div className="divider" />
          <button
            className="text-button danger"
            disabled={generating || !!runningTask}
            onClick={() => setDialog("delete")}
          >
            <Trash2 size={15} />
            Delete this project
          </button>
        </Modal>
      )}
      {dialog === "delete" && (
        <Modal title="Delete this project?" onClose={() => setDialog(null)}>
          <p>
            “{project.title}” and its conversation, memory, and tasks will be
            removed from this device. This cannot be undone.
          </p>
          <div className="button-row">
            <button className="button" onClick={exportBackup}>
              <Download size={16} />
              Back up first
            </button>
            <button
              className="button danger-button"
              onClick={() => {
                update((s) => {
                  const remaining = s.projects.filter(
                    (p) => p.id !== project.id,
                  );
                  if (!remaining.length) remaining.push(createProject());
                  return {
                    ...s,
                    projects: remaining,
                    activeId: remaining[0].id,
                  };
                });
                setDialog(null);
                setInput("");
                setToast("Project deleted.");
              }}
            >
              Delete project
            </button>
          </div>
        </Modal>
      )}
      {dialog === "help" && (
        <Modal
          title="Keep a good thought going"
          onClose={() => setDialog(null)}
        >
          <div className="help-steps">
            <section>
              <span>
                <MessageSquare size={21} />
              </span>
              <div>
                <h3>Think, wherever you are.</h3>
                <p>
                  Start writing immediately. Guided mode offers reusable
                  worksheets. Download the local model for actual AI responses,
                  generated on your own device.
                </p>
              </div>
            </section>
            <section>
              <span>
                <BookOpen size={21} />
              </span>
              <div>
                <h3>Keep the important bits.</h3>
                <p>
                  Save goals, decisions, assumptions, and questions to project
                  memory. You choose what stays; Relay doesn’t silently turn a
                  suggestion into a decision.
                </p>
              </div>
            </section>
            <section>
              <span>
                <Cloud size={21} />
              </span>
              <div>
                <h3>Pick up online.</h3>
                <p>
                  Copy the context into any AI chat, or queue a task and connect
                  your own free OpenRouter access. Tasks keep the version of
                  your thinking they started with.
                </p>
              </div>
            </section>
          </div>
          <div className="note-box">
            <ShieldCheck size={21} />
            <span>
              No Relay account, analytics, or server-side chat storage. Model
              downloads contact Hugging Face and GitHub. Only tasks you run
              online send conversation content to a provider.
            </span>
          </div>
          {installPrompt ? (
            <button
              className="button primary full"
              onClick={async () => {
                await installPrompt.prompt();
                setInstallPrompt(null);
              }}
            >
              <Download size={17} />
              Install Relay
            </button>
          ) : (
            <p className="muted">
              To keep Relay handy, use your browser’s Install app or Add to Home
              Screen option. Visit once online and finish the model download
              before going offline.
            </p>
          )}
          <div className="button-row">
            <a
              href="https://github.com/Jameslovecs/relay-offline"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-link"
            >
              Source & setup guide
              <ExternalLink size={14} />
            </a>
            <a
              href="https://github.com/Jameslovecs/relay-offline/issues"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-link"
            >
              Report an issue
              <ExternalLink size={14} />
            </a>
          </div>
        </Modal>
      )}
    </div>
  );
}
