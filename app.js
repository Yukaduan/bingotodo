const STORAGE_KEY = "modern_todo_items_v1";
const THEME_KEY = "modern_todo_theme_v1";
const TAGS_KEY = "modern_todo_tags_v1";
const BINGO_STORAGE_KEY = "modern_todo_bingo_v1";
const BINGO_CURRENT_KEY = "modern_todo_bingo_current_v1";

const DEFAULT_TAGS = [
  { id: "work", label: "工作", tone: "sky" },
  { id: "personal", label: "个人", tone: "amber" },
  { id: "urgent", label: "紧急", tone: "rose" },
];

function loadTagsFromStorage() {
  try {
    const raw = localStorage.getItem(TAGS_KEY);
    if (!raw) return DEFAULT_TAGS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_TAGS;
    const valid = parsed.filter(
      (t) =>
        t &&
        typeof t.id === "string" &&
        typeof t.label === "string" &&
        typeof t.tone === "string"
    );
    return valid.length ? valid : DEFAULT_TAGS;
  } catch {
    return DEFAULT_TAGS;
  }
}

function saveTagsToStorage(tags) {
  try {
    localStorage.setItem(TAGS_KEY, JSON.stringify(tags));
  } catch {
    // ignore
  }
}

function loadTodosFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item) =>
        typeof item === "object" &&
        typeof item.id === "string" &&
        typeof item.text === "string" &&
        typeof item.completed === "boolean" &&
        (item.tag === undefined || typeof item.tag === "string")
    );
  } catch (e) {
    console.warn("Failed to load todos from storage", e);
    return [];
  }
}

function saveTodosToStorage(todos) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
  } catch (e) {
    console.warn("Failed to save todos to storage", e);
  }
}

function generateId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("todo-form");
  const input = document.getElementById("todo-input");
  const list = document.getElementById("todo-list");
  const counter = document.getElementById("task-counter");
  const emptyState = document.getElementById("empty-state");
  const clearCompletedBtn = document.getElementById("clear-completed");
  const tabs = document.querySelectorAll(".tab");
  const progressBar = document.getElementById("progress-bar");
  const progressPercent = document.getElementById("progress-percent");
  const tagSelect = document.getElementById("todo-tag");
  const statTotal = document.getElementById("stat-total");
  const statCompletedPercent = document.getElementById("stat-completed-percent");
  const statRemaining = document.getElementById("stat-remaining");
  const themeToggle = document.getElementById("theme-toggle");
  const themeToggleIcon = document.getElementById("theme-toggle-icon");
  const themeToggleLabel = document.getElementById("theme-toggle-label");
  const exportBtn = document.getElementById("export-data");
  const importInput = document.getElementById("import-data");
  const manageTagsBtn = document.getElementById("manage-tags");
  const exportTxtBtn = document.getElementById("export-txt");
  const bingoGrid = document.getElementById("bingo-grid");
  const bingoCardList = document.getElementById("bingo-card-list");
  const bingoAddCardBtn = document.getElementById("bingo-add-card");
  const bingoShuffleBtn = document.getElementById("bingo-shuffle");
  const bingoClearBtn = document.getElementById("bingo-clear");
  const bingoToast = document.getElementById("bingo-toast");
  const voiceToggleBtn = document.getElementById("voice-toggle");

  let todos = loadTodosFromStorage();
  let tags = loadTagsFromStorage();
  let currentFilter = "all";
  let currentTagFilter = null;
  let sortableInstance = null;
  let bingoCards = [];
  let currentBingoCardId = null;
  let recognition = null;
  let isListening = false;

  function getTagMeta(id) {
    return tags.find((t) => t.id === id) || null;
  }

  function getTagLabel(id) {
    const meta = getTagMeta(id);
    if (meta) return meta.label;
    if (!id) return "未分类";
    return String(id);
  }

  function tagToneClass(tone) {
    switch (tone) {
      case "rose":
        return "border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-300";
      case "sky":
        return "border-sky-200 bg-sky-50 text-sky-600 hover:bg-sky-100 dark:border-sky-900/70 dark:bg-sky-950/40 dark:text-sky-300";
      case "emerald":
        return "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-300";
      case "amber":
      default:
        return "border-amber-200 bg-amber-50 text-amber-600 hover:bg-amber-100 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-300";
    }
  }

  // ------- Bingo 数据 -------
  function loadBingoFromStorage() {
    try {
      const raw = localStorage.getItem(BINGO_STORAGE_KEY);
      const rawCurrent = localStorage.getItem(BINGO_CURRENT_KEY);
      let parsed = [];
      if (raw) {
        parsed = JSON.parse(raw);
      }
      if (!Array.isArray(parsed) || !parsed.length) {
        const defaultCard = {
          id: `card_${Date.now()}`,
          name: "我的 Bingo",
          cells: Array.from({ length: 9 }).map(() => ({
            text: "",
            done: false,
          })),
        };
        bingoCards = [defaultCard];
        currentBingoCardId = defaultCard.id;
        saveBingoToStorage();
      } else {
        bingoCards = parsed.map((card) => ({
          id: card.id || `card_${Math.random().toString(36).slice(2, 8)}`,
          name: typeof card.name === "string" ? card.name : "未命名",
          cells: Array.from({ length: 9 }).map((_, idx) => {
            const c = (card.cells && card.cells[idx]) || {};
            return {
              text: typeof c.text === "string" ? c.text : "",
              done: !!c.done,
            };
          }),
        }));
        currentBingoCardId =
          rawCurrent && bingoCards.find((c) => c.id === rawCurrent)
            ? rawCurrent
            : bingoCards[0].id;
      }
    } catch {
      bingoCards = [
        {
          id: `card_${Date.now()}`,
          name: "我的 Bingo",
          cells: Array.from({ length: 9 }).map(() => ({
            text: "",
            done: false,
          })),
        },
      ];
      currentBingoCardId = bingoCards[0].id;
      saveBingoToStorage();
    }
  }

  function saveBingoToStorage() {
    try {
      localStorage.setItem(BINGO_STORAGE_KEY, JSON.stringify(bingoCards));
      if (currentBingoCardId) {
        localStorage.setItem(BINGO_CURRENT_KEY, currentBingoCardId);
      }
    } catch {
      // ignore
    }
  }

  function getCurrentBingoCard() {
    return bingoCards.find((c) => c.id === currentBingoCardId) || bingoCards[0];
  }

  function showBingoToast() {
    if (!bingoToast) return;
    bingoToast.classList.add("show");
    setTimeout(() => {
      bingoToast.classList.remove("show");
    }, 1200);
  }

  function checkBingoWin() {
    const card = getCurrentBingoCard();
    if (!card) return;
    const cells = card.cells;
    const lines = [
      [0, 1, 2],
      [3, 4, 5],
      [6, 7, 8],
      [0, 3, 6],
      [1, 4, 7],
      [2, 5, 8],
      [0, 4, 8],
      [2, 4, 6],
    ];
    const hasLine = lines.some((line) =>
      line.every((idx) => cells[idx].done && cells[idx].text.trim() !== "")
    );
    if (hasLine) {
      showBingoToast();
    }
  }

  function renderBingoCards() {
    if (!bingoCardList) return;
    bingoCardList.innerHTML = "";
    bingoCards.forEach((card) => {
      const isActive = card.id === currentBingoCardId;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className =
        "group inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-medium transition " +
        (isActive
          ? "border-violet-500 bg-violet-600 text-white shadow-sm shadow-violet-500/50"
          : "border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100 dark:border-violet-800 dark:bg-violet-950/60 dark:text-violet-100 dark:hover:bg-violet-900");
      btn.dataset.id = card.id;
      btn.innerHTML = `<span>📌 ${card.name}</span>`;

      const del = document.createElement("button");
      del.type = "button";
      del.className =
        "ml-1 inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] text-violet-200/80 transition group-hover:bg-violet-700 group-hover:text-white dark:text-violet-400/70";
      del.textContent = "✕";
      del.title = "删除卡片";
      del.addEventListener("click", (e) => {
        e.stopPropagation();
        if (bingoCards.length <= 1) {
          alert("至少保留一张卡片。");
          return;
        }
        bingoCards = bingoCards.filter((c) => c.id !== card.id);
        if (currentBingoCardId === card.id) {
          currentBingoCardId = bingoCards[0].id;
        }
        saveBingoToStorage();
        renderBingoCards();
        renderBingoGrid();
      });

      btn.addEventListener("click", () => {
        if (currentBingoCardId === card.id) return;
        currentBingoCardId = card.id;
        saveBingoToStorage();
        renderBingoCards();
        renderBingoGrid();
      });

      btn.appendChild(del);
      bingoCardList.appendChild(btn);
    });
  }

  function renderBingoGrid() {
    if (!bingoGrid) return;
    const card = getCurrentBingoCard();
    if (!card) return;
    bingoGrid.innerHTML = "";
    card.cells.forEach((cell, idx) => {
      const button = document.createElement("button");
      const hasText = cell.text.trim() !== "";
      const isDone = cell.done;
      button.type = "button";
      button.className =
        "relative flex h-20 items-center justify-center rounded-xl border text-center text-sm font-medium transition shadow-sm sm:h-24 " +
        (isDone
          ? "border-amber-400 bg-amber-100 text-amber-800 shadow-amber-300/60 dark:border-amber-500 dark:bg-amber-900/70 dark:text-amber-50"
          : "border-violet-200/80 bg-white/80 text-violet-800 hover:bg-violet-50 dark:border-violet-800/80 dark:bg-violet-950/40 dark:text-violet-100 dark:hover:bg-violet-900/60");
      button.dataset.index = String(idx);

      const inner = document.createElement("div");
      inner.className =
        "px-1 text-xs sm:text-sm flex flex-col items-center justify-center gap-1";
      const emojiSpan = document.createElement("div");
      emojiSpan.className = "text-base";
      emojiSpan.textContent = hasText ? (isDone ? "🏆" : "⭐️") : "📝";

      const textSpan = document.createElement("div");
      textSpan.className =
        "max-w-[7rem] break-words leading-snug " +
        (isDone ? "line-through opacity-80" : "opacity-90");
      textSpan.textContent = hasText ? cell.text : "点击填写目标";

      inner.appendChild(emojiSpan);
      inner.appendChild(textSpan);
      button.appendChild(inner);

      button.addEventListener("click", () => {
        const currentCard = getCurrentBingoCard();
        const c = currentCard.cells[idx];
        const trimmed = c.text.trim();
        if (!trimmed) {
          const input = window.prompt("请输入这个格子的目标内容：", "");
          if (input && input.trim()) {
            c.text = input.trim();
            c.done = false;
            saveBingoToStorage();
            renderBingoGrid();
          }
        } else {
          c.done = !c.done;
          saveBingoToStorage();
          renderBingoGrid();
          checkBingoWin();
        }
      });

      bingoGrid.appendChild(button);
    });
  }

  // ------- 语音识别 -------
  (function initVoiceControl() {
    if (!voiceToggleBtn) return;
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      voiceToggleBtn.disabled = true;
      voiceToggleBtn.title = "当前浏览器不支持语音识别（需要 Chrome 等）";
      voiceToggleBtn.classList.add("opacity-40", "cursor-not-allowed");
      return;
    }

    recognition = new SpeechRecognition();
    recognition.lang = "zh-CN";
    recognition.continuous = false;
    recognition.interimResults = false;

    function setListeningState(listening) {
      isListening = listening;
      if (listening) {
        voiceToggleBtn.classList.add(
          "bg-rose-500",
          "text-white",
          "border-rose-500",
          "animate-pulse"
        );
        voiceToggleBtn.classList.remove("text-rose-500");
        voiceToggleBtn.title = "正在听你说，点击停止";
      } else {
        voiceToggleBtn.classList.remove(
          "bg-rose-500",
          "text-white",
          "border-rose-500",
          "animate-pulse"
        );
        voiceToggleBtn.classList.add("text-rose-500");
        voiceToggleBtn.title = "语音添加待办（需要浏览器支持）";
      }
    }

    recognition.addEventListener("start", () => {
      setListeningState(true);
    });

    recognition.addEventListener("end", () => {
      setListeningState(false);
    });

    recognition.addEventListener("result", (event) => {
      const transcript = Array.from(event.results)
        .map((r) => r[0].transcript)
        .join("")
        .trim();
      if (!transcript) return;
      if (input) {
        input.value = transcript;
      }
      addTodo(transcript);
    });

    recognition.addEventListener("error", () => {
      setListeningState(false);
    });

    voiceToggleBtn.addEventListener("click", () => {
      if (!recognition) return;
      try {
        if (isListening) {
          recognition.stop();
        } else {
          recognition.start();
        }
      } catch {
        // 某些浏览器在快速点击 start/stop 时可能抛错，忽略即可
      }
    });
  })();

  function renderTagSelect() {
    if (!tagSelect) return;
    tagSelect.innerHTML = "";
    tags.forEach((tag) => {
      const option = document.createElement("option");
      option.value = tag.id;
      option.textContent = tag.label;
      tagSelect.appendChild(option);
    });
    if (!tagSelect.value && tags[0]) {
      tagSelect.value = tags[0].id;
    }
  }

  function applyTheme(theme) {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
      themeToggleIcon.textContent = "☀️";
      themeToggleLabel.textContent = "浅色模式";
    } else {
      root.classList.remove("dark");
      themeToggleIcon.textContent = "🌙";
      themeToggleLabel.textContent = "深色模式";
    }
  }

  (function initTheme() {
    const stored = localStorage.getItem(THEME_KEY);
    const prefersDark = window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    const theme = stored || (prefersDark ? "dark" : "light");
    applyTheme(theme);
  })();

  function updateCounter() {
    const activeCount = todos.filter((t) => !t.completed).length;
    const totalCount = todos.length;
    const parts = [];
    parts.push(`${totalCount} 个任务`);
    parts.push(`${activeCount} 个未完成`);
    counter.textContent = parts.join(" · ");

    const completedCount = totalCount === 0 ? 0 : totalCount - activeCount;
    const percent = totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);

    if (progressBar && progressPercent) {
      progressBar.style.width = `${percent}%`;
      progressPercent.textContent = `${percent}%`;
    }

    if (statTotal) statTotal.textContent = String(totalCount);
    if (statCompletedPercent) {
      statCompletedPercent.textContent = `${percent}%`;
    }
    if (statRemaining) statRemaining.textContent = String(activeCount);
  }

  function updateEmptyState() {
    emptyState.style.display = todos.length === 0 ? "block" : "none";
  }

  function getFilteredTodos() {
    let result = todos;
    if (currentFilter === "active") {
      result = result.filter((t) => !t.completed);
    } else if (currentFilter === "completed") {
      result = result.filter((t) => t.completed);
    }
    if (currentTagFilter) {
      result = result.filter((t) => t.tag === currentTagFilter);
    }
    return result;
  }

  function renderTodos() {
    list.innerHTML = "";
    const visibleTodos = getFilteredTodos();

    visibleTodos.forEach((todo) => {
      const li = document.createElement("li");
      li.className =
        "todo-item group flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm transition shadow-sm bg-white/70 hover:bg-white hover:shadow dark:bg-slate-900/70 dark:hover:bg-slate-900" +
        (todo.completed ? " completed opacity-80" : "");
      li.dataset.id = todo.id;

      const left = document.createElement("div");
      left.className = "todo-left flex min-w-0 flex-1 items-center gap-2";

      const checkbox = document.createElement("button");
      checkbox.type = "button";
      checkbox.className =
        "checkbox inline-flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full border border-emerald-300 bg-emerald-50 text-[11px] text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-500/70 dark:bg-emerald-900/40 dark:text-emerald-200";
      checkbox.setAttribute("aria-label", "切换完成状态");

      const checkboxInner = document.createElement("span");
      checkboxInner.className = "checkbox-inner leading-none";
      checkboxInner.textContent = todo.completed ? "✓" : "";
      checkbox.appendChild(checkboxInner);

      const text = document.createElement("div");
      text.className =
        "todo-text flex-1 truncate text-slate-800 dark:text-slate-100" +
        (todo.completed ? " line-through text-slate-400 dark:text-slate-500" : "");
      text.textContent = todo.text;
      text.title = todo.text;

      const tagBtn = document.createElement("button");
      tagBtn.type = "button";
      const meta = getTagMeta(todo.tag);
      const toneClass = tagToneClass(meta ? meta.tone : "amber");
      tagBtn.className =
        "ml-1 inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium transition " +
        toneClass;
      tagBtn.textContent = getTagLabel(todo.tag);
      tagBtn.setAttribute("data-tag", todo.tag || "");

      left.appendChild(checkbox);
      left.appendChild(text);
      left.appendChild(tagBtn);

      const actions = document.createElement("div");
      actions.className = "todo-actions ml-1 flex items-center gap-1 opacity-0 transition group-hover:opacity-100";

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className =
        "icon-button danger inline-flex h-6 w-6 items-center justify-center rounded-full text-xs text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:text-slate-500 dark:hover:bg-rose-950/50 dark:hover:text-rose-300";
      deleteBtn.setAttribute("aria-label", "删除任务");
      deleteBtn.innerHTML = "✕";

      actions.appendChild(deleteBtn);

      li.appendChild(left);
      li.appendChild(actions);
      list.appendChild(li);

      li.classList.add("todo-item-enter");
      requestAnimationFrame(() => {
        li.classList.add("todo-item-enter-active");
        li.classList.remove("todo-item-enter");
      });
    });

    updateCounter();
    updateEmptyState();
    clearCompletedBtn.disabled = !todos.some((t) => t.completed);

    if (!sortableInstance && window.Sortable) {
      sortableInstance = new Sortable(list, {
        animation: 150,
        handle: ".todo-left",
        onEnd() {
          const ids = Array.from(list.children).map((el) => el.dataset.id);
          const map = new Map(todos.map((t) => [t.id, t]));
          todos = ids.map((id) => map.get(id)).filter(Boolean);
          saveTodosToStorage(todos);
          updateCounter();
        },
      });
    }
  }

  function addTodo(text) {
    const trimmed = text.trim();
    if (!trimmed) return;
    const newTodo = {
      id: generateId(),
      text: trimmed,
      completed: false,
      tag: tagSelect && tagSelect.value ? tagSelect.value : (tags[0] && tags[0].id) || "personal",
    };
    todos.unshift(newTodo);
    saveTodosToStorage(todos);
    renderTodos();
  }

  function toggleTodo(id) {
    const idx = todos.findIndex((t) => t.id === id);
    if (idx === -1) return;
    todos[idx] = { ...todos[idx], completed: !todos[idx].completed };
    saveTodosToStorage(todos);
    renderTodos();
  }

  function deleteTodo(id) {
    const itemEl = list.querySelector(`.todo-item[data-id="${id}"]`);
    if (itemEl) {
      itemEl.classList.add("todo-item-exit");
      requestAnimationFrame(() => {
        itemEl.classList.add("todo-item-exit-active");
      });
      setTimeout(() => {
        todos = todos.filter((t) => t.id !== id);
        saveTodosToStorage(todos);
        renderTodos();
      }, 160);
    } else {
      todos = todos.filter((t) => t.id !== id);
      saveTodosToStorage(todos);
      renderTodos();
    }
  }

  function clearCompleted() {
    todos = todos.filter((t) => !t.completed);
    saveTodosToStorage(todos);
    renderTodos();
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!input.value.trim()) return;
    addTodo(input.value);
    input.value = "";
  });

  list.addEventListener("click", (event) => {
    const target = event.target;
    const item = target.closest(".todo-item");
    if (!item) return;
    const id = item.dataset.id;
    if (!id) return;

    if (target.closest(".checkbox")) {
      toggleTodo(id);
    } else if (target.closest("[data-tag]")) {
      const tag = target.closest("[data-tag]").getAttribute("data-tag");
      currentTagFilter = currentTagFilter === tag ? null : tag;
      renderTodos();
    } else if (target.closest(".icon-button.danger")) {
      deleteTodo(id);
    }
  });

  list.addEventListener("dblclick", (event) => {
    const target = event.target;
    const item = target.closest(".todo-item");
    if (!item) return;
    if (!target.classList.contains("todo-text")) return;

    const id = item.dataset.id;
    const todo = todos.find((t) => t.id === id);
    if (!todo) return;

    const originalText = todo.text;
    const inputEl = document.createElement("input");
    inputEl.type = "text";
    inputEl.value = originalText;
    inputEl.className =
      "w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-sm text-slate-800 outline-none ring-0 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-emerald-400 dark:focus:ring-emerald-900/50";

    const textEl = item.querySelector(".todo-text");
    if (!textEl) return;
    textEl.replaceWith(inputEl);
    inputEl.focus();
    inputEl.select();

    const finishEdit = (commit) => {
      const newValue = inputEl.value.trim();
      if (commit && newValue && newValue !== originalText) {
        todo.text = newValue;
        saveTodosToStorage(todos);
      }
      renderTodos();
    };

    inputEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        finishEdit(true);
      } else if (e.key === "Escape") {
        e.preventDefault();
        finishEdit(false);
      }
    });

    inputEl.addEventListener("blur", () => finishEdit(true), { once: true });
  });

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const filter = tab.dataset.filter;
      if (!filter || filter === currentFilter) return;
      currentFilter = filter;
      tabs.forEach((t) => t.classList.toggle("active", t === tab));
      renderTodos();
    });
  });

  clearCompletedBtn.addEventListener("click", () => {
    if (!todos.some((t) => t.completed)) return;
    clearCompleted();
  });

  themeToggle.addEventListener("click", () => {
    const isDark = document.documentElement.classList.contains("dark");
    const next = isDark ? "light" : "dark";
    applyTheme(next);
    localStorage.setItem(THEME_KEY, next);
  });

  manageTagsBtn.addEventListener("click", () => {
    const current = tags.map((t) => t.label).join("，");
    const input = window.prompt(
      "请输入分类名称，以中文逗号或英文逗号分隔（例如：工作，个人，学习）",
      current || "工作，个人，紧急"
    );
    if (!input) return;
    const parts = input
      .split(/[，,]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!parts.length) return;
    const tones = ["sky", "amber", "rose", "emerald"];
    tags = parts.map((label, index) => {
      const id = `tag_${index}_${label}`;
      return {
        id,
        label,
        tone: tones[index % tones.length],
      };
    });
    saveTagsToStorage(tags);
    renderTagSelect();
    renderTodos();
  });

  exportBtn.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(todos, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "todos-backup.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });

  exportTxtBtn.addEventListener("click", () => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, "0");
    const dd = String(today.getDate()).padStart(2, "0");
    const header = `待办事项导出 - ${yyyy}-${mm}-${dd}`;

    const completed = todos.filter((t) => t.completed);
    const uncompleted = todos.filter((t) => !t.completed);

    const lines = [header, "", "【已完成】"];
    if (completed.length === 0) {
      lines.push("（无）");
    } else {
      completed.forEach((t) => {
        lines.push(`- [${getTagLabel(t.tag)}] ${t.text}`);
      });
    }

    lines.push("", "【未完成】");
    if (uncompleted.length === 0) {
      lines.push("（无）");
    } else {
      uncompleted.forEach((t) => {
        lines.push(`- [${getTagLabel(t.tag)}] ${t.text}`);
      });
    }

    const blob = new Blob([lines.join("\n")], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `todos-${yyyy}${mm}${dd}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });

  importInput.addEventListener("change", (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(e.target.result);
        if (!Array.isArray(parsed)) return;
        todos = parsed
          .filter(
            (item) =>
              typeof item === "object" &&
              typeof item.id === "string" &&
              typeof item.text === "string" &&
              typeof item.completed === "boolean"
          )
          .map((item) => ({
            ...item,
            tag: item.tag || "personal",
          }));
        saveTodosToStorage(todos);
        renderTodos();
      } catch {
        // ignore invalid file
      } finally {
        importInput.value = "";
      }
    };
    reader.readAsText(file, "utf-8");
  });

  // 初始化 Bingo
  loadBingoFromStorage();
  renderBingoCards();
  renderBingoGrid();

  if (bingoAddCardBtn) {
    bingoAddCardBtn.addEventListener("click", () => {
      const name =
        window.prompt("请输入新 Bingo 卡片名称：", "新的 Bingo 卡片") ||
        "新的 Bingo 卡片";
      const card = {
        id: `card_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: name.trim() || "未命名",
        cells: Array.from({ length: 9 }).map(() => ({
          text: "",
          done: false,
        })),
      };
      bingoCards.push(card);
      currentBingoCardId = card.id;
      saveBingoToStorage();
      renderBingoCards();
      renderBingoGrid();
    });
  }

  if (bingoShuffleBtn) {
    bingoShuffleBtn.addEventListener("click", () => {
      const card = getCurrentBingoCard();
      if (!card) return;
      const existing = card.cells.map((c) => ({ ...c }));
      for (let i = existing.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [existing[i], existing[j]] = [existing[j], existing[i]];
      }
      card.cells = existing;
      saveBingoToStorage();
      renderBingoGrid();
    });
  }

  if (bingoClearBtn) {
    bingoClearBtn.addEventListener("click", () => {
      const card = getCurrentBingoCard();
      if (!card) return;
      if (!window.confirm("确定要清空当前 Bingo 卡片的所有内容与勾选状态吗？")) {
        return;
      }
      card.cells = Array.from({ length: 9 }).map(() => ({
        text: "",
        done: false,
      }));
      saveBingoToStorage();
      renderBingoGrid();
    });
  }

  renderTagSelect();
  renderTodos();
});

