import { useReducer, useEffect, useState, useRef, useCallback } from "react";

// ─── TypeScript-style interfaces (JSDoc) ─────────────────────────────────────
/**
 * @typedef {'todo' | 'inprogress' | 'done'} ColumnId
 * @typedef {{ id: string; title: string; description: string; columnId: ColumnId; createdAt: number }} Task
 * @typedef {{ todo: Task[]; inprogress: Task[]; done: Task[] }} BoardState
 */

// ─── Constants ────────────────────────────────────────────────────────────────
const STORAGE_KEY = "flow-kanban-v1";

const COLUMNS = [
  { id: "todo",       label: "To Do",       accent: "#7C3AED", light: "#EDE9FE", dot: "#7C3AED" },
  { id: "inprogress", label: "In Progress",  accent: "#0EA5E9", light: "#E0F2FE", dot: "#0EA5E9" },
  { id: "done",       label: "Done",         accent: "#10B981", light: "#D1FAE5", dot: "#10B981" },
];

const COLUMN_ORDER = ["todo", "inprogress", "done"];

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

// ─── Reducer ──────────────────────────────────────────────────────────────────
const initialState = { todo: [], inprogress: [], done: [] };

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return initialState;
    const parsed = JSON.parse(raw);
    // Validate shape
    if (parsed && parsed.todo && parsed.inprogress && parsed.done) return parsed;
  } catch {}
  return initialState;
}

function boardReducer(state, action) {
  switch (action.type) {
    case "ADD_TASK": {
      const task = {
        id: uid(),
        title: action.title.trim(),
        description: action.description.trim(),
        columnId: "todo",
        createdAt: Date.now(),
      };
      return { ...state, todo: [task, ...state.todo] };
    }
    case "DELETE_TASK": {
      const col = action.columnId;
      return { ...state, [col]: state[col].filter((t) => t.id !== action.id) };
    }
    case "MOVE_TASK": {
      const { task, from, to } = action;
      if (from === to) return state;
      const updatedTask = { ...task, columnId: to };
      return {
        ...state,
        [from]: state[from].filter((t) => t.id !== task.id),
        [to]: [updatedTask, ...state[to]],
      };
    }
    case "REORDER_TASK": {
      // For drag-and-drop within same column
      const { columnId, fromIndex, toIndex } = action;
      const col = [...state[columnId]];
      const [moved] = col.splice(fromIndex, 1);
      col.splice(toIndex, 0, moved);
      return { ...state, [columnId]: col };
    }
    case "DRAG_MOVE": {
      // Move task from one column to a specific position
      const { task, from, to, toIndex } = action;
      if (from === to) return state;
      const updatedTask = { ...task, columnId: to };
      const fromCol = state[from].filter((t) => t.id !== task.id);
      const toCol = [...state[to]];
      toCol.splice(toIndex, 0, updatedTask);
      return { ...state, [from]: fromCol, [to]: toCol };
    }
    case "HYDRATE":
      return action.state;
    default:
      return state;
  }
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function Badge({ col }) {
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", justifyContent: "center",
      minWidth: 20, height: 20, borderRadius: 10,
      background: col.light, color: col.accent,
      fontSize: 11, fontWeight: 700, padding: "0 6px",
      fontFamily: "monospace",
    }}>
      {col.count}
    </span>
  );
}

function TaskCard({ task, col, allCols, dispatch, isDragging, dragHandleProps }) {
  const [showMoveMenu, setShowMoveMenu] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const menuRef = useRef(null);

  const targets = COLUMNS.filter((c) => c.id !== task.columnId);

  useEffect(() => {
    if (!showMoveMenu) return;
    const handler = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setShowMoveMenu(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [showMoveMenu]);

  return (
    <div
      {...dragHandleProps}
      style={{
        background: "var(--card-bg)",
        border: "1px solid var(--card-border)",
        borderRadius: 12,
        padding: "14px 16px",
        marginBottom: 10,
        cursor: isDragging ? "grabbing" : "grab",
        opacity: isDragging ? 0.5 : 1,
        transition: "box-shadow 0.15s, opacity 0.15s",
        boxShadow: isDragging ? "none" : "0 1px 3px rgba(0,0,0,0.06)",
        position: "relative",
        userSelect: "none",
      }}
      onMouseEnter={e => { if (!isDragging) e.currentTarget.style.boxShadow = "0 4px 12px rgba(0,0,0,0.10)"; }}
      onMouseLeave={e => { e.currentTarget.style.boxShadow = "0 1px 3px rgba(0,0,0,0.06)"; }}
    >
      {/* Colored left accent */}
      <div style={{
        position: "absolute", left: 0, top: 12, bottom: 12,
        width: 3, borderRadius: "0 3px 3px 0",
        background: col.accent,
      }} />

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
        <p style={{ margin: 0, fontWeight: 600, fontSize: 14, color: "var(--text-primary)", lineHeight: 1.4, flex: 1 }}>
          {task.title}
        </p>
        <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
          {/* Move button */}
          <div style={{ position: "relative" }} ref={menuRef}>
            <button
              onClick={(e) => { e.stopPropagation(); setShowMoveMenu((v) => !v); }}
              title="Move task"
              style={{
                background: "none", border: "1px solid var(--card-border)",
                borderRadius: 6, width: 28, height: 28,
                display: "flex", alignItems: "center", justifyContent: "center",
                cursor: "pointer", color: "var(--text-secondary)", fontSize: 14,
                transition: "background 0.1s",
              }}
              onMouseEnter={e => e.currentTarget.style.background = "var(--hover-bg)"}
              onMouseLeave={e => e.currentTarget.style.background = "none"}
            >
              ⇄
            </button>
            {showMoveMenu && (
              <div style={{
                position: "absolute", right: 0, top: 32, zIndex: 50,
                background: "var(--card-bg)", border: "1px solid var(--card-border)",
                borderRadius: 8, boxShadow: "0 8px 24px rgba(0,0,0,0.14)",
                padding: 6, minWidth: 130,
              }}>
                <p style={{ margin: "0 0 4px", padding: "2px 8px", fontSize: 11, color: "var(--text-secondary)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                  Move to
                </p>
                {targets.map((t) => (
                  <button key={t.id}
                    onClick={() => {
                      dispatch({ type: "MOVE_TASK", task, from: task.columnId, to: t.id });
                      setShowMoveMenu(false);
                    }}
                    style={{
                      display: "flex", alignItems: "center", gap: 8,
                      width: "100%", background: "none", border: "none",
                      padding: "6px 8px", borderRadius: 6,
                      cursor: "pointer", fontSize: 13, color: "var(--text-primary)",
                      textAlign: "left",
                    }}
                    onMouseEnter={e => e.currentTarget.style.background = "var(--hover-bg)"}
                    onMouseLeave={e => e.currentTarget.style.background = "none"}
                  >
                    <span style={{ width: 8, height: 8, borderRadius: "50%", background: t.accent, flexShrink: 0 }} />
                    {t.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Delete button */}
          {confirmDelete ? (
            <div style={{ display: "flex", gap: 3 }}>
              <button onClick={() => dispatch({ type: "DELETE_TASK", id: task.id, columnId: task.columnId })}
                style={{ background: "#EF4444", border: "none", borderRadius: 6, width: 28, height: 28, cursor: "pointer", color: "#fff", fontSize: 12, fontWeight: 700 }}>
                ✓
              </button>
              <button onClick={() => setConfirmDelete(false)}
                style={{ background: "none", border: "1px solid var(--card-border)", borderRadius: 6, width: 28, height: 28, cursor: "pointer", color: "var(--text-secondary)", fontSize: 12 }}>
                ✕
              </button>
            </div>
          ) : (
            <button onClick={() => setConfirmDelete(true)} title="Delete task"
              style={{
                background: "none", border: "1px solid var(--card-border)",
                borderRadius: 6, width: 28, height: 28,
                display: "flex", alignItems: "center", justifyContent: "center",
                cursor: "pointer", color: "var(--text-secondary)", fontSize: 14,
                transition: "all 0.1s",
              }}
              onMouseEnter={e => { e.currentTarget.style.background = "#FEF2F2"; e.currentTarget.style.color = "#EF4444"; e.currentTarget.style.borderColor = "#FCA5A5"; }}
              onMouseLeave={e => { e.currentTarget.style.background = "none"; e.currentTarget.style.color = "var(--text-secondary)"; e.currentTarget.style.borderColor = "var(--card-border)"; }}
            >
              🗑
            </button>
          )}
        </div>
      </div>

      {task.description && (
        <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.5 }}>
          {task.description}
        </p>
      )}

      <p style={{ margin: "8px 0 0", fontSize: 11, color: "var(--text-tertiary)" }}>
        {new Date(task.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
      </p>
    </div>
  );
}

function AddTaskModal({ onAdd, onClose }) {
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [error, setError] = useState("");
  const inputRef = useRef(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const handleSubmit = () => {
    if (!title.trim()) { setError("Title is required."); return; }
    onAdd(title, desc);
    onClose();
  };

  const handleKey = (e) => { if (e.key === "Enter" && !e.shiftKey) handleSubmit(); if (e.key === "Escape") onClose(); };

  return (
    <div style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)",
      display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100,
      animation: "fadeIn 0.15s ease",
    }} onClick={onClose}>
      <div style={{
        background: "var(--card-bg)", borderRadius: 16,
        padding: 28, width: "min(460px, 90vw)",
        boxShadow: "0 20px 60px rgba(0,0,0,0.22)",
        animation: "slideUp 0.2s ease",
      }} onClick={e => e.stopPropagation()}>
        <h2 style={{ margin: "0 0 20px", fontSize: 18, fontWeight: 700, color: "var(--text-primary)" }}>
          New Task
        </h2>

        <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
          Title <span style={{ color: "#EF4444" }}>*</span>
        </label>
        <input ref={inputRef} value={title}
          onChange={e => { setTitle(e.target.value); setError(""); }}
          onKeyDown={handleKey}
          placeholder="What needs to be done?"
          style={{
            width: "100%", boxSizing: "border-box",
            padding: "10px 14px", borderRadius: 8,
            border: `1.5px solid ${error ? "#EF4444" : "var(--card-border)"}`,
            background: "var(--input-bg)", color: "var(--text-primary)",
            fontSize: 14, outline: "none", marginBottom: error ? 4 : 16,
            transition: "border-color 0.15s",
          }}
          onFocus={e => { if (!error) e.target.style.borderColor = "#7C3AED"; }}
          onBlur={e => { if (!error) e.target.style.borderColor = "var(--card-border)"; }}
        />
        {error && <p style={{ color: "#EF4444", fontSize: 12, margin: "0 0 12px" }}>{error}</p>}

        <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
          Description <span style={{ color: "var(--text-tertiary)", fontWeight: 400 }}>(optional)</span>
        </label>
        <textarea value={desc} onChange={e => setDesc(e.target.value)} onKeyDown={e => { if (e.key === "Escape") onClose(); }}
          placeholder="Add more context..."
          rows={3}
          style={{
            width: "100%", boxSizing: "border-box",
            padding: "10px 14px", borderRadius: 8,
            border: "1.5px solid var(--card-border)",
            background: "var(--input-bg)", color: "var(--text-primary)",
            fontSize: 14, outline: "none", resize: "vertical", marginBottom: 20,
            fontFamily: "inherit", lineHeight: 1.5,
            transition: "border-color 0.15s",
          }}
          onFocus={e => e.target.style.borderColor = "#7C3AED"}
          onBlur={e => e.target.style.borderColor = "var(--card-border)"}
        />

        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
          <button onClick={onClose}
            style={{
              padding: "9px 18px", borderRadius: 8, border: "1.5px solid var(--card-border)",
              background: "none", cursor: "pointer", fontSize: 14, color: "var(--text-secondary)",
              fontWeight: 500,
            }}
            onMouseEnter={e => e.currentTarget.style.background = "var(--hover-bg)"}
            onMouseLeave={e => e.currentTarget.style.background = "none"}
          >
            Cancel
          </button>
          <button onClick={handleSubmit}
            style={{
              padding: "9px 22px", borderRadius: 8, border: "none",
              background: "linear-gradient(135deg, #7C3AED, #6D28D9)",
              cursor: "pointer", fontSize: 14, color: "#fff", fontWeight: 600,
              boxShadow: "0 2px 8px rgba(124,58,237,0.35)",
              transition: "opacity 0.15s, transform 0.1s",
            }}
            onMouseEnter={e => e.currentTarget.style.opacity = "0.9"}
            onMouseLeave={e => e.currentTarget.style.opacity = "1"}
            onMouseDown={e => e.currentTarget.style.transform = "scale(0.97)"}
            onMouseUp={e => e.currentTarget.style.transform = "scale(1)"}
          >
            Add Task
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Drag and Drop logic ──────────────────────────────────────────────────────
function useDragDrop(state, dispatch) {
  const dragData = useRef(null); // { task, fromCol, fromIndex, cardEl }
  const [draggingId, setDraggingId] = useState(null);
  const [dropTarget, setDropTarget] = useState(null); // { colId, index }

  const onDragStart = useCallback((task, fromCol, fromIndex, e) => {
    dragData.current = { task, fromCol, fromIndex };
    setDraggingId(task.id);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", task.id);
  }, []);

  const onDragEnd = useCallback(() => {
    setDraggingId(null);
    setDropTarget(null);
    dragData.current = null;
  }, []);

  const onDragOver = useCallback((colId, index, e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setDropTarget({ colId, index });
  }, []);

  const onDrop = useCallback((colId, index, e) => {
    e.preventDefault();
    if (!dragData.current) return;
    const { task, fromCol } = dragData.current;
    if (fromCol === colId) {
      const fromIndex = state[fromCol].findIndex(t => t.id === task.id);
      dispatch({ type: "REORDER_TASK", columnId: colId, fromIndex, toIndex: index });
    } else {
      dispatch({ type: "DRAG_MOVE", task, from: fromCol, to: colId, toIndex: index });
    }
    setDraggingId(null);
    setDropTarget(null);
    dragData.current = null;
  }, [state, dispatch]);

  return { draggingId, dropTarget, onDragStart, onDragEnd, onDragOver, onDrop };
}

// ─── Column ───────────────────────────────────────────────────────────────────
function Column({ col, tasks, dispatch, drag }) {
  const { draggingId, dropTarget, onDragStart, onDragEnd, onDragOver, onDrop } = drag;

  return (
    <div style={{
      flex: 1, minWidth: 0,
      display: "flex", flexDirection: "column",
      background: "var(--col-bg)",
      borderRadius: 16, padding: "16px 14px",
      border: "1px solid var(--col-border)",
      minHeight: 200,
    }}>
      {/* Column header */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
        <span style={{ width: 10, height: 10, borderRadius: "50%", background: col.accent, flexShrink: 0 }} />
        <h2 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: "var(--text-primary)", letterSpacing: "0.01em", flex: 1 }}>
          {col.label}
        </h2>
        <Badge col={{ ...col, count: tasks.length }} />
      </div>

      {/* Drop zone at top */}
      <div
        onDragOver={e => onDragOver(col.id, 0, e)}
        onDrop={e => onDrop(col.id, 0, e)}
        style={{
          height: (dropTarget?.colId === col.id && dropTarget?.index === 0 && draggingId) ? 44 : 0,
          background: col.light,
          borderRadius: 8, border: `2px dashed ${col.accent}`,
          transition: "height 0.15s",
          overflow: "hidden", flexShrink: 0,
          marginBottom: (dropTarget?.colId === col.id && dropTarget?.index === 0 && draggingId) ? 8 : 0,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: 12, color: col.accent, fontWeight: 600,
        }}
      >
        Drop here
      </div>

      {/* Task list */}
      <div style={{ flex: 1 }}>
        {tasks.length === 0 ? (
          <div
            onDragOver={e => onDragOver(col.id, 0, e)}
            onDrop={e => onDrop(col.id, 0, e)}
            style={{
              display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
              padding: "32px 16px", textAlign: "center",
              border: `1.5px dashed var(--empty-border)`,
              borderRadius: 10, minHeight: 120,
              background: draggingId ? col.light : "transparent",
              transition: "background 0.15s",
            }}
          >
            <span style={{ fontSize: 28, marginBottom: 8, opacity: 0.4 }}>
              {col.id === "todo" ? "📋" : col.id === "inprogress" ? "⚙️" : "✅"}
            </span>
            <p style={{ margin: 0, fontSize: 13, color: "var(--text-tertiary)", fontWeight: 500 }}>
              No tasks here
            </p>
            <p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--text-tertiary)" }}>
              {col.id === "todo" ? "Add a task to get started" : "Move tasks from other columns"}
            </p>
          </div>
        ) : (
          tasks.map((task, i) => (
            <div key={task.id}>
              <div
                draggable
                onDragStart={e => onDragStart(task, col.id, i, e)}
                onDragEnd={onDragEnd}
              >
                <TaskCard
                  task={task} col={col} dispatch={dispatch}
                  isDragging={draggingId === task.id}
                  dragHandleProps={{}}
                />
              </div>
              {/* Drop zone between cards */}
              <div
                onDragOver={e => onDragOver(col.id, i + 1, e)}
                onDrop={e => onDrop(col.id, i + 1, e)}
                style={{
                  height: (dropTarget?.colId === col.id && dropTarget?.index === i + 1 && draggingId && draggingId !== task.id) ? 44 : 4,
                  background: (dropTarget?.colId === col.id && dropTarget?.index === i + 1 && draggingId) ? col.light : "transparent",
                  borderRadius: 8,
                  border: (dropTarget?.colId === col.id && dropTarget?.index === i + 1 && draggingId) ? `2px dashed ${col.accent}` : "none",
                  transition: "height 0.15s, background 0.15s",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 12, color: col.accent, fontWeight: 600,
                  overflow: "hidden",
                  marginBottom: (dropTarget?.colId === col.id && dropTarget?.index === i + 1 && draggingId) ? 8 : 0,
                }}
              >
                {(dropTarget?.colId === col.id && dropTarget?.index === i + 1 && draggingId) ? "Drop here" : ""}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function FlowKanban() {
  const [state, dispatch] = useReducer(boardReducer, initialState);
  const [hydrated, setHydrated] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [darkMode, setDarkMode] = useState(
    () => window.matchMedia?.("(prefers-color-scheme: dark)").matches
  );

  // Hydrate from localStorage
  useEffect(() => {
    const saved = loadState();
    dispatch({ type: "HYDRATE", state: saved });
    setHydrated(true);
  }, []);

  // Persist to localStorage
  useEffect(() => {
    if (!hydrated) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
  }, [state, hydrated]);

  const drag = useDragDrop(state, dispatch);

  const totalTasks = state.todo.length + state.inprogress.length + state.done.length;
  const progress = totalTasks === 0 ? 0 : Math.round((state.done.length / totalTasks) * 100);

  const theme = {
    "--card-bg": darkMode ? "#1E1E2E" : "#FFFFFF",
    "--card-border": darkMode ? "#2D2D44" : "#E5E7EB",
    "--col-bg": darkMode ? "#16162A" : "#F9FAFB",
    "--col-border": darkMode ? "#252538" : "#E5E7EB",
    "--text-primary": darkMode ? "#E2E8F0" : "#111827",
    "--text-secondary": darkMode ? "#94A3B8" : "#6B7280",
    "--text-tertiary": darkMode ? "#64748B" : "#9CA3AF",
    "--input-bg": darkMode ? "#252538" : "#F9FAFB",
    "--hover-bg": darkMode ? "#252538" : "#F3F4F6",
    "--empty-border": darkMode ? "#2D2D44" : "#D1D5DB",
    "--app-bg": darkMode ? "#0F0F1A" : "#F3F4F6",
    "--header-bg": darkMode ? "#1A1A2E" : "#FFFFFF",
  };

  return (
    <div style={{ ...theme, minHeight: "100vh", background: "var(--app-bg)", fontFamily: "'Inter', system-ui, sans-serif" }}>
      <style>{`
        @keyframes fadeIn { from { opacity: 0 } to { opacity: 1 } }
        @keyframes slideUp { from { opacity: 0; transform: translateY(20px) } to { opacity: 1; transform: translateY(0) } }
        * { box-sizing: border-box; }
        ::-webkit-scrollbar { width: 6px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: #94A3B8; border-radius: 3px; }
      `}</style>

      {/* Header */}
      <header style={{
        background: "var(--header-bg)",
        borderBottom: "1px solid var(--card-border)",
        padding: "0 28px", height: 60,
        display: "flex", alignItems: "center", justifyContent: "space-between",
        position: "sticky", top: 0, zIndex: 40,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{
            width: 30, height: 30, borderRadius: 8,
            background: "linear-gradient(135deg, #7C3AED, #0EA5E9)",
            display: "flex", alignItems: "center", justifyContent: "center",
            color: "#fff", fontSize: 16, fontWeight: 800,
          }}>F</div>
          <span style={{ fontSize: 18, fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.02em" }}>
            Flow
          </span>
          <span style={{ fontSize: 13, color: "var(--text-tertiary)", marginLeft: 4 }}>
            · {totalTasks} task{totalTasks !== 1 ? "s" : ""}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {/* Progress pill */}
          {totalTasks > 0 && (
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div style={{ width: 80, height: 4, borderRadius: 2, background: "var(--col-border)", overflow: "hidden" }}>
                <div style={{ width: `${progress}%`, height: "100%", background: "#10B981", borderRadius: 2, transition: "width 0.4s ease" }} />
              </div>
              <span style={{ fontSize: 12, color: "var(--text-secondary)", fontWeight: 600 }}>{progress}%</span>
            </div>
          )}

          <button onClick={() => setDarkMode(d => !d)}
            title="Toggle dark mode"
            style={{
              background: "none", border: "1.5px solid var(--card-border)",
              borderRadius: 8, width: 34, height: 34, cursor: "pointer",
              fontSize: 16, display: "flex", alignItems: "center", justifyContent: "center",
              color: "var(--text-secondary)", transition: "background 0.15s",
            }}
            onMouseEnter={e => e.currentTarget.style.background = "var(--hover-bg)"}
            onMouseLeave={e => e.currentTarget.style.background = "none"}
          >
            {darkMode ? "☀️" : "🌙"}
          </button>

          <button onClick={() => setShowModal(true)}
            style={{
              display: "flex", alignItems: "center", gap: 6,
              padding: "8px 16px", borderRadius: 8, border: "none",
              background: "linear-gradient(135deg, #7C3AED, #6D28D9)",
              color: "#fff", fontSize: 14, fontWeight: 600, cursor: "pointer",
              boxShadow: "0 2px 8px rgba(124,58,237,0.3)",
              transition: "opacity 0.15s, transform 0.1s",
            }}
            onMouseEnter={e => e.currentTarget.style.opacity = "0.9"}
            onMouseLeave={e => e.currentTarget.style.opacity = "1"}
            onMouseDown={e => e.currentTarget.style.transform = "scale(0.97)"}
            onMouseUp={e => e.currentTarget.style.transform = "scale(1)"}
          >
            <span style={{ fontSize: 18, lineHeight: 1 }}>+</span> New Task
          </button>
        </div>
      </header>

      {/* Board */}
      <main style={{ padding: "24px 28px", display: "flex", gap: 16, alignItems: "flex-start", overflowX: "auto", minHeight: "calc(100vh - 60px)" }}>
        {COLUMNS.map((col) => (
          <Column
            key={col.id}
            col={col}
            tasks={state[col.id]}
            dispatch={dispatch}
            drag={drag}
          />
        ))}
      </main>

      {showModal && (
        <AddTaskModal
          onAdd={(title, desc) => dispatch({ type: "ADD_TASK", title, description: desc })}
          onClose={() => setShowModal(false)}
        />
      )}
    </div>
  );
}
