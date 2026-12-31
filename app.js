
"use strict";

/* ==========================================
   SARA — WORD GAME
   Pure JavaScript / Telegram Mini App
========================================== */

(() => {
  const tg = window.Telegram?.WebApp || null;

  const STORAGE_KEY = "sara_word_game_v5";
  const CHEST_INTERVAL = 12 * 60 * 60 * 1000;
  const HINT_COST = 70;
  const $ = id => document.getElementById(id);

  /* ========================================
     TELEGRAM
  ======================================== */

  try {
    tg?.ready();
    tg?.expand();
    tg?.setBackgroundColor("#111111");
    tg?.setHeaderColor("#111111");
  } catch (error) {
    console.warn("Telegram initialization:", error);
  }

  /* ========================================
     WORD DATABASE
  ======================================== */

  const WORDS = {
    classic: [
      ["ДОМ", "крыша, стены, жильё"],
      ["КОТ", "усы, питомец, мурлыканье"],
      ["ЛЕС", "деревья, природа, чаща"],
      ["МОРЕ", "волны, пляж, соль"],
      ["РЕКА", "течение, берег, вода"],
      ["КНИГА", "страницы, читать, обложка"],
      ["ОКНО", "стекло, рама, подоконник"],
      ["ЗИМА", "снег, мороз, декабрь"],
      ["САД", "яблоки, деревья, участок"],
      ["МУЗЫКА", "ноты, звук, мелодия"],
      ["РАДУГА", "цвета, дождь, небо"],
      ["КОМПАС", "север, стрелка, путь"],
      ["ОБЛАКО", "небо, белое, плывёт"],
      ["ПЛАНЕТА", "космос, орбита, Земля"],
      ["КОРАБЛЬ", "море, палуба, капитан"],
      ["ПОДАРОК", "праздник, упаковка, сюрприз"],
      ["САМОЛЕТ", "небо, крылья, полёт"],
      ["БАБОЧКА", "крылья, цветок, насекомое"],
      ["ВОДОПАД", "скала, поток, высота"],
      ["КОЛЕСО", "машина, круг, движение"]
    ],

    timed: [
      ["МЯЧ", "спорт, круглый, игра"],
      ["ЛУК", "овощ, слёзы, огород"],
      ["ЧАСЫ", "время, стрелки, циферблат"],
      ["ПАРК", "деревья, прогулка, аллея"],
      ["ЗВУК", "слух, музыка, волна"],
      ["МОЛОКО", "корова, белое, завтрак"],
      ["ВОКЗАЛ", "поезд, платформа, билет"],
      ["ФОНАРЬ", "улица, свет, столб"],
      ["ЗВЕЗДА", "космос, сияние, ночь"],
      ["ПАРУСА", "ветер, корабль, ткань"],
      ["КАРМАН", "одежда, мелочь, хранить"],
      ["СНЕЖОК", "зима, белый, ком"],
      ["ПРИЗРАК", "дух, тайна, ночь"],
      ["САМОКАТ", "колёса, дорога, транспорт"],
      ["МОЛОТОК", "гвоздь, инструмент, удар"]
    ],

    hard: [
      ["ГРОЗА", "молния, гром, ливень"],
      ["ШТОРМ", "волны, ветер, океан"],
      ["КРЫЛЬЯ", "полёт, птица, самолёт"],
      ["ЗАГАДКА", "тайна, вопрос, разгадка"],
      ["ЛЕДНИК", "холод, гора, лёд"],
      ["МЕТЕОР", "космос, вспышка, небо"],
      ["ОСТРОВ", "суша, вода, берег"],
      ["КРЕПОСТЬ", "стены, защита, башни"],
      ["ГОРИЗОНТ", "линия, даль, небо"],
      ["ЛАБИРИНТ", "повороты, выход, путь"],
      ["ПЕРЕХОД", "дороги, движение, светофор"],
      ["ВОДОПАД", "скала, поток, высота"],
      ["ПРИЗРАК", "дух, прозрачный, ночь"],
      ["ПУТЕШЕСТВИЕ", "дорога, открытия, поездка"],
      ["ВПЕЧАТЛЕНИЕ", "эмоции, память, событие"]
    ]
  };

  const KEY_ROWS = [
    "ЙЦУКЕНГШЩЗХЪ",
    "ФЫВАПРОЛДЖЭ",
    "ЯЧСМИТЬБЮ"
  ];

  /* ========================================
     DEFAULT STATE
  ======================================== */

  const DEFAULT_STATE = {
    coins: 150,
    theme: "dark",
    sound: true,

    progress: {
      classic: 1,
      timed: 1,
      hard: 1
    },

    completed: {
      classic: [],
      timed: [],
      hard: []
    },

    dailyCompleted: "",
    chestAt: 0,

    totalWins: 0,
    totalAttempts: 0,
    bestStreak: 0,
    currentStreak: 0,
    lastWinDate: "",

    history: [],
    updatedAt: 0
  };

  function deepCopy(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function normalizeState(data) {
    const base = deepCopy(DEFAULT_STATE);

    if (!data || typeof data !== "object") {
      return base;
    }

    return {
      ...base,
      ...data,

      progress: {
        ...base.progress,
        ...(data.progress || {})
      },

      completed: {
        ...base.completed,
        ...(data.completed || {})
      },

      history: Array.isArray(data.history)
        ? data.history.slice(0, 100)
        : []
    };
  }

  function loadState() {
    try {
      const value = localStorage.getItem(STORAGE_KEY);

      return value
        ? normalizeState(JSON.parse(value))
        : deepCopy(DEFAULT_STATE);

    } catch (error) {
      console.warn("LocalStorage error:", error);
      return deepCopy(DEFAULT_STATE);
    }
  }

  let state = loadState();

  /* ========================================
     RUNTIME STATE
  ======================================== */

  let screen = "home";
  let previousScreen = "home";

  let game = null;

  let currentMode = "classic";
  let currentLevel = 1;

  let answer = "";
  let associations = "";

  let guesses = [];
  let input = [];
  let cursor = 0;

  let keyboardStatus = {};

  let hintUsed = {
    letter: false,
    association: false
  };

  let timerInterval = null;
  let timeLeft = 60;

  let toastTimeout = null;
  let chestInterval = null;

  let modalAction = null;

  /* ========================================
     STORAGE
  ======================================== */

  function saveState() {
    state.updatedAt = Date.now();

    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(state)
      );
    } catch (error) {
      console.warn("Save error:", error);
    }

    updateHeader();

    if (tg?.CloudStorage?.setItem) {
      try {
        tg.CloudStorage.setItem(
          STORAGE_KEY,
          JSON.stringify(state),
          error => {
            if (error) {
              console.warn("Cloud save error:", error);
            }
          }
        );
      } catch (error) {
        console.warn("CloudStorage unavailable:", error);
      }
    }
  }

  function loadCloudState() {
    if (!tg?.CloudStorage?.getItem) {
      return;
    }

    try {
      tg.CloudStorage.getItem(
        STORAGE_KEY,
        (error, value) => {
          if (error || !value) return;

          try {
            const cloud = normalizeState(
              JSON.parse(value)
            );

            if (
              Number(cloud.updatedAt || 0) >
              Number(state.updatedAt || 0)
            ) {
              state = cloud;

              localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify(state)
              );

              renderScreen();
              applyTheme();
            }

          } catch (e) {
            console.warn("Cloud data error:", e);
          }
        }
      );
    } catch (error) {
      console.warn(error);
    }
  }

  /* ========================================
     UTILITIES
  ======================================== */

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function formatTime(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));

    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;

    return [
      String(h).padStart(2, "0"),
      String(m).padStart(2, "0"),
      String(s).padStart(2, "0")
    ].join(":");
  }

  function dateKey(date = new Date()) {
    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0")
    ].join("-");
  }

  function toast(message) {
    const element = $("toast");

    element.textContent = message;
    element.classList.add("show");

    clearTimeout(toastTimeout);

    toastTimeout = setTimeout(() => {
      element.classList.remove("show");
    }, 2300);

    if (state.sound) {
      try {
        tg?.HapticFeedback?.impactOccurred("light");
      } catch (_) {}
    }
  }

  function haptic(type = "light") {
    try {
      tg?.HapticFeedback?.impactOccurred(type);
    } catch (_) {}
  }

  /* ========================================
     THEME
  ======================================== */

  function applyTheme() {
    document.body.classList.toggle(
      "dark",
      state.theme === "dark"
    );

    document.body.classList.toggle(
      "light",
      state.theme === "light"
    );

    const meta = document.querySelector(
      'meta[name="theme-color"]'
    );

    if (meta) {
      meta.content =
        state.theme === "dark"
          ? "#111111"
          : "#f0eff4";
    }

    try {
      tg?.setHeaderColor(
        state.theme === "dark"
          ? "#111111"
          : "#f0eff4"
      );

      tg?.setBackgroundColor(
        state.theme === "dark"
          ? "#111111"
          : "#f0eff4"
      );
    } catch (_) {}
  }

  function toggleTheme() {
    state.theme =
      state.theme === "dark"
        ? "light"
        : "dark";

    saveState();
    applyTheme();

    toast(
      state.theme === "dark"
        ? "Тёмная тема включена"
        : "Светлая тема включена"
    );

    if (screen === "profile") {
      renderScreen();
    }
  }

  /* ========================================
     HEADER
  ======================================== */

  function updateHeader() {
    const button = $("sound-button");

    if (button) {
      button.textContent = state.sound ? "🔊" : "🔇";
    }
  }

  /* ========================================
     CHEST
  ======================================== */

  function chestRemaining() {
    if (!state.chestAt) return 0;

    return Math.max(
      0,
      state.chestAt + CHEST_INTERVAL - Date.now()
    );
  }

  function openChest() {
    if (chestRemaining() > 0) {
      toast("Сундук пока закрыт");
      return;
    }

    state.chestAt = Date.now();
    state.coins += 100;

    saveState();
    renderScreen();

    toast("🎁 Получено 100 монет!");
    haptic("medium");
  }

  function chestHTML() {
    const remaining = chestRemaining();

    return `
      <section class="chest-card">
        <div class="chest-row">
          <div class="chest-icon">🎁</div>

          <div class="chest-info">
            <div class="chest-title">
              Ежедневный сундук
            </div>

            <div class="chest-timer" id="chest-timer">
              ${
                remaining > 0
                  ? "Следующий сундук через " +
                    formatTime(remaining)
                  : "Бесплатные 100 монет"
              }
            </div>
          </div>

          <button
            class="chest-button"
            data-action="chest"
            id="chest-button"
            ${remaining > 0 ? "disabled" : ""}
          >
            ${
              remaining > 0
                ? "ЗАКРЫТ"
                : "ОТКРЫТЬ · +100"
            }
          </button>
        </div>
      </section>
    `;
  }

  function refreshChest() {
    const timer = $("chest-timer");
    const button = $("chest-button");

    if (!timer || !button) return;

    const remaining = chestRemaining();

    if (remaining > 0) {
      timer.textContent =
        "Следующий сундук через " +
        formatTime(remaining);

      button.disabled = true;
      button.textContent = "ЗАКРЫТ";
    } else {
      timer.textContent = "Бесплатные 100 монет";
      button.disabled = false;
      button.textContent = "ОТКРЫТЬ · +100";
    }
  }

  /* ========================================
     MODAL
  ======================================== */

  function showModal(icon, title, message, buttons) {
    $("modal-icon").textContent = icon;
    $("modal-title").textContent = title;
    $("modal-message").textContent = message;

    const container = $("modal-actions");

    container.innerHTML = "";

    buttons.forEach((button, index) => {
      const element = document.createElement("button");

      element.type = "button";
      element.textContent = button.label;

      if (button.secondary) {
        element.classList.add("secondary");
      }

      element.dataset.modalIndex = String(index);

      container.appendChild(element);
    });

    modalAction = buttons;

    $("modal").classList.remove("hidden");
  }

  function closeModal() {
    $("modal").classList.add("hidden");
    modalAction = null;
  }

  function confirmReset() {
    showModal(
      "⚠️",
      "Сбросить прогресс?",
      "Все монеты, открытые уровни и статистика будут удалены.",
      [
        {
          label: "Отмена",
          secondary: true,
          action: closeModal
        },
        {
          label: "Сбросить",
          action: () => {
            state = deepCopy(DEFAULT_STATE);

            saveState();
            applyTheme();

            stopTimer();
            game = null;

            closeModal();
            navigate("home");

            toast("Прогресс сброшен");
          }
        }
      ]
    );
  }

  /* ========================================
     NAVIGATION
  ======================================== */

  function navigate(nextScreen) {
    if (screen === "game" && nextScreen !== "game") {
      stopTimer();
    }

    previousScreen = screen;
    screen = nextScreen;

    renderScreen();
  }

  function goBack() {
    if (screen === "game") {
      stopTimer();

      if (currentMode === "daily") {
        navigate("home");
      } else {
        navigate("levels");
      }

      return;
    }

    if (screen === "levels") {
      navigate("home");
      return;
    }

    navigate("home");
  }

  function renderNavigation() {
    document.querySelectorAll(".nav-item").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.screen === screen
      );
    });

    $("bottom-nav").classList.toggle(
      "hidden",
      screen === "game" || screen === "levels"
    );
  }

  /* ========================================
     HOME
  ======================================== */

  function completedCount() {
    return (
      state.completed.classic.length +
      state.completed.timed.length +
      state.completed.hard.length +
      (state.dailyCompleted ? 1 : 0)
    );
  }

  function renderHome() {
    const wins = completedCount();

    const percentage = Math.min(
      100,
      Math.round(wins / 60 * 100)
    );

    return `
      <div class="page">

        <div class="page-heading">
          <div>
            <h1>Привет, игрок! 👋</h1>
            <div class="page-subtitle">
              Проверь свою сообразительность
            </div>
          </div>

          <div class="coin-badge">
            <span class="coin-icon">●</span>
            <span>${state.coins}</span>
          </div>
        </div>

        <div class="home-balance">
          <div>
            <div class="balance-caption">
              ТВОЙ БАЛАНС
            </div>

            <div class="coin-large">
              ${state.coins} 🟡
            </div>
          </div>

          <div style="font-size:30px">🪙</div>
        </div>

        ${chestHTML()}

        <div class="section-title">
          ВЫБЕРИ РЕЖИМ ИГРЫ
        </div>

        <div class="mode-list">

          <button class="mode-card" data-action="mode" data-mode="classic">
            <div class="mode-icon">🧩</div>

            <div class="mode-content">
              <div class="mode-name">
                Классический режим
              </div>

              <div class="mode-description">
                Угадывай слова по буквам
              </div>
            </div>

            <div class="mode-arrow">›</div>
          </button>

          <button class="mode-card" data-action="mode" data-mode="timed">
            <div class="mode-icon">⏱️</div>

            <div class="mode-content">
              <div class="mode-name">
                На время
              </div>

              <div class="mode-description">
                Успей за 60 секунд
              </div>
            </div>

            <div class="mode-arrow">›</div>
          </button>

          <button class="mode-card" data-action="mode" data-mode="daily">
            <div class="mode-icon">🌟</div>

            <div class="mode-content">
              <div class="mode-name">
                Слово дня
              </div>

              <div class="mode-description">
                Одинаковое слово для всех
              </div>
            </div>

            <div class="mode-arrow">›</div>
          </button>

          <button class="mode-card" data-action="mode" data-mode="hard">
            <div class="mode-icon">🔥</div>

            <div class="mode-content">
              <div class="mode-name">
                Сложные слова
              </div>

              <div class="mode-description">
                Больше букв и меньше попыток
              </div>
            </div>

            <div class="mode-arrow">›</div>
          </button>

        </div>

        <div class="progress-card">
          <div class="progress-head">
            <span>🏆 ТВОЙ ПРОГРЕСС</span>
            <span>${wins} уровней</span>
          </div>

          <div class="progress-track">
            <div class="progress-fill"
                 style="width:${percentage}%"></div>
          </div>

          <div class="home-achievements">

            <div class="mini-stat">
              <div class="mini-stat-icon">💡</div>
              <div class="mini-stat-value">
                ${state.coins}
              </div>
              <div class="mini-stat-label">
                Монет
              </div>
            </div>

            <div class="mini-stat">
              <div class="mini-stat-icon">🏆</div>
              <div class="mini-stat-value">
                ${state.totalWins}
              </div>
              <div class="mini-stat-label">
                Побед
              </div>
            </div>

          </div>
        </div>

      </div>
    `;
  }

  /* ========================================
     LEVELS
  ======================================== */

  function getPool(mode) {
    return WORDS[mode] || WORDS.classic;
  }

  function renderLevels() {
    const pool = getPool(currentMode);

    const unlocked = state.progress[currentMode] || 1;

    const names = {
      classic: "Классические уровни",
      timed: "Уровни на время",
      hard: "Сложные уровни"
    };

    let html = `
      <div class="page">

        <div class="page-heading">
          <div>
            <h1>${names[currentMode]}</h1>
            <div class="page-subtitle">
              Выбери открытый уровень
            </div>
          </div>

          <button class="back-button"
                  data-action="back">‹</button>
        </div>

        <div class="levels-grid">
    `;

    for (let i = 1; i <= 30; i++) {
      const open = i <= unlocked;

      const completed =
        state.completed[currentMode].includes(i);

      let cls = "level-button";

      if (!open) {
        cls += " locked";
      } else if (completed) {
        cls += " completed";
      } else {
        cls += " open";
      }

      html += `
        <button
          class="${cls}"
          data-action="level"
          data-level="${i}"
          ${open ? "" : "disabled"}
        >
          ${completed ? "✓" : open ? i : "🔒"}
        </button>
      `;
    }

    html += `
        </div>
      </div>
    `;

    return html;
  }

  /* ========================================
     DAILY WORD
  ======================================== */

  function getDailyWord() {
    const date = dateKey();

    let seed = 0;

    for (const char of date) {
      seed = (
        seed * 31 + char.charCodeAt(0)
      ) >>> 0;
    }

    const pool = [
      ...WORDS.classic,
      ...WORDS.timed,
      ...WORDS.hard
    ];

    return pool[seed % pool.length];
  }

  /* ========================================
     GAME INITIALIZATION
  ======================================== */

  function startGame(level) {
    currentLevel = level;

    const data =
      currentMode === "daily"
        ? getDailyWord()
        : getPool(currentMode)[
            (level - 1) % getPool(currentMode).length
          ];

    answer = data[0];
    associations = data[1];

    guesses = [];

    input = Array(answer.length).fill("");

    cursor = 0;

    keyboardStatus = {};

    hintUsed = {
      letter: false,
      association: false
    };

    timeLeft = 60;

    game = {
      startedAt: Date.now(),
      finished: false
    };

    screen = "game";

    renderScreen();

    if (currentMode === "timed") {
      startTimer();
    }

    haptic("light");
  }

  /* ========================================
     GAME TIMER
  ======================================== */

  function stopTimer() {
    if (timerInterval !== null) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function startTimer() {
    stopTimer();

    timerInterval = setInterval(() => {
      if (screen !== "game" || !game || game.finished) {
        stopTimer();
        return;
      }

      timeLeft--;

      const element = $("timer-value");

      if (element) {
        element.textContent = timeLeft;
      }

      if (timeLeft <= 0) {
        stopTimer();
        finishLoss("Время закончилось!");
      }

    }, 1000);
  }

  /* ========================================
     GAME BOARD
  ======================================== */

  function getMaxAttempts() {
    return currentMode === "hard" ? 5 : 6;
  }

  function renderBoard() {
    const board = $("game-board");

    if (!board) return;

    const length = answer.length;
    const rows = getMaxAttempts();

    board.style.gridTemplateColumns =
      `repeat(${length}, minmax(0, 1fr))`;

    let html = "";

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < length; c++) {
        let letter = "";
        let cls = "tile";

        if (r < guesses.length) {
          const guess = guesses[r];

          letter = guess.letters[c];
          cls += " " + guess.result[c];

        } else if (r === guesses.length) {
          letter = input[c] || "";

          if (cursor === c) {
            cls += " active-cell";
          }
        }

        html += `
          <button
            type="button"
            class="${cls}"
            data-action="cell"
            data-cell="${c}"
            ${r === guesses.length ? "" : "disabled"}
          >
            ${escapeHTML(letter)}
          </button>
        `;
      }
    }

    board.innerHTML = html;

    const check = $("check-button");

    if (check) {
      check.disabled =
        !input.every(Boolean) ||
        guesses.length >= rows;
    }
  }

  /* ========================================
     KEYBOARD
  ======================================== */

  function renderKeyboard() {
    const container = $("keyboard");

    if (!container) return;

    let html = "";

    KEY_ROWS.forEach((row, rowIndex) => {
      html += '<div class="key-row">';

      [...row].forEach(letter => {
        const status = keyboardStatus[letter];

        let cls = "key";

        if (status) {
          cls += " known-" + status;
        }

        html += `
          <button
            type="button"
            class="${cls}"
            data-action="letter"
            data-letter="${letter}"
          >
            ${letter}
          </button>
        `;
      });

      if (rowIndex === 2) {
        html += `
          <button
            type="button"
            class="key backspace"
            data-action="backspace"
          >⌫</button>
        `;
      }

      html += "</div>";
    });

    container.innerHTML = html;
  }

  /* ========================================
     INPUT
  ======================================== */

  function addLetter(letter) {
    if (!game || game.finished) return;

    if (guesses.length >= getMaxAttempts()) return;

    if (cursor >= input.length) return;

    input[cursor] = letter;

    if (cursor < input.length - 1) {
      cursor++;
    }

    renderBoard();

    haptic("light");
  }

  function deleteLetter() {
    if (!game || game.finished) return;

    if (cursor > 0 && input[cursor] === "") {
      cursor--;
    }

    input[cursor] = "";

    renderBoard();
  }

  function selectCell(index) {
    if (
      index < 0 ||
      index >= input.length ||
      guesses.length >= getMaxAttempts()
    ) {
      return;
    }

    cursor = index;

    renderBoard();
  }

  /* ========================================
     WORD EVALUATION
     Handles duplicate letters correctly
  ======================================== */

  function evaluateWord(guess, target) {
    const letters = [...guess];
    const answerLetters = [...target];

    const result = Array(letters.length).fill("absent");

    const remaining = {};

    for (let i = 0; i < answerLetters.length; i++) {
      if (letters[i] === answerLetters[i]) {
        result[i] = "correct";
      } else {
        const letter = answerLetters[i];

        remaining[letter] =
          (remaining[letter] || 0) + 1;
      }
    }

    for (let i = 0; i < letters.length; i++) {
      if (result[i] === "correct") continue;

      const letter = letters[i];

      if (remaining[letter] > 0) {
        result[i] = "present";
        remaining[letter]--;
      }
    }

    return result;
  }

  /* ========================================
     KEYBOARD COLORS
  ======================================== */

  function updateKeyboardStatus(letters, results) {
    const priority = {
      absent: 1,
      present: 2,
      correct: 3
    };

    letters.forEach((letter, index) => {
      const next = results[index];
      const old = keyboardStatus[letter];

      if (!old || priority[next] > priority[old]) {
        keyboardStatus[letter] = next;
      }
    });
  }

  /* ========================================
     CHECK WORD
  ======================================== */

  function checkWord() {
    if (!game || game.finished) return;

    if (!input.every(Boolean)) {
      toast("Заполни все клетки!");
      return;
    }

    const guess = input.join("");

    const result = evaluateWord(guess, answer);

    guesses.push({
      letters: [...guess],
      result
    });

    state.totalAttempts++;

    updateKeyboardStatus(
      [...guess],
      result
    );

    input = Array(answer.length).fill("");
    cursor = 0;

    renderBoard();
    renderKeyboard();

    haptic("medium");

    if (result.every(item => item === "correct")) {
      finishWin();
      return;
    }

    if (guesses.length >= getMaxAttempts()) {
      finishLoss("Попытки закончились!");
    }
  }

  /* ========================================
     REWARDS
  ======================================== */

  function calculateReward() {
    const base = 30;

    const extra = Math.max(
      0,
      answer.length - 3
    ) * 10;

    const difficulty =
      currentMode === "hard" ? 20 : 0;

    const speed =
      currentMode === "timed" && timeLeft > 30
        ? 10
        : 0;

    return Math.min(
      100,
      base + extra + difficulty + speed
    );
  }

  function updateStreak() {
    const today = dateKey();

    if (state.lastWinDate === today) {
      return;
    }

    const yesterday = new Date();

    yesterday.setDate(yesterday.getDate() - 1);

    if (state.lastWinDate === dateKey(yesterday)) {
      state.currentStreak++;
    } else {
      state.currentStreak = 1;
    }

    state.lastWinDate = today;

    state.bestStreak = Math.max(
      state.bestStreak,
      state.currentStreak
    );
  }

  function addHistory(reward, won) {
    state.history.unshift({
      word: answer,
      mode: currentMode,
      level: currentLevel,
      reward,
      won,
      attempts: guesses.length,
      date: new Date().toLocaleString("ru-RU")
    });

    state.history = state.history.slice(0, 100);
  }

  /* ========================================
     WIN
  ======================================== */

  function finishWin() {
    if (!game || game.finished) return;

    game.finished = true;

    stopTimer();

    const alreadyCompleted =
      currentMode === "daily"
        ? state.dailyCompleted === dateKey()
        : state.completed[currentMode].includes(currentLevel);

    const reward = alreadyCompleted
      ? 0
      : calculateReward();

    if (currentMode === "daily") {
      state.dailyCompleted = dateKey();
    } else {
      if (!alreadyCompleted) {
        state.completed[currentMode].push(currentLevel);
      }

      state.progress[currentMode] = Math.max(
        state.progress[currentMode] || 1,
        currentLevel + 1
      );
    }

    if (!alreadyCompleted) {
      state.coins += reward;
      state.totalWins++;
      updateStreak();
      addHistory(reward, true);
    }

    saveState();

    haptic("heavy");

    showModal(
      "🎉",
      "Отлично!",
      `Ты угадал слово «${answer}»! ${
        reward
          ? "Награда: +" + reward + " монет."
          : "Ты уже получал награду за этот уровень."
      }`,
      [
        {
          label:
            currentMode === "daily"
              ? "На главную"
              : "Следующий уровень",

          action: () => {
            closeModal();

            if (currentMode === "daily") {
              game = null;
              navigate("home");
            } else {
              startGame(currentLevel + 1);
            }
          }
        },

        {
          label: "В меню",
          secondary: true,

          action: () => {
            closeModal();
            game = null;
            navigate("home");
          }
        }
      ]
    );
  }

  /* ========================================
     LOSS
  ======================================== */

  function finishLoss(reason) {
    if (!game || game.finished) return;

    game.finished = true;

    stopTimer();

    addHistory(0, false);

    saveState();

    haptic("heavy");

    showModal(
      "😔",
      "Попробуй ещё раз",
      `${reason} Загаданное слово: «${answer}».`,
      [
        {
          label: "Повторить",
          action: () => {
            closeModal();
            startGame(currentLevel);
          }
        },

        {
          label: "В меню",
          secondary: true,
          action: () => {
            closeModal();
            game = null;
            navigate("home");
          }
        }
      ]
    );
  }

  /* ========================================
     HINTS
  ======================================== */

  function buyHint(type) {
    if (!game || game.finished) return;

    if (guesses.length >= getMaxAttempts()) {
      toast("Уровень уже завершён");
      return;
    }

    if (hintUsed[type]) {
      toast("Эта подсказка уже использована");
      return;
    }

    if (state.coins < HINT_COST) {
      toast("Недостаточно монет! Нужно 70");
      return;
    }

    if (type === "letter") {
      const candidates = [];

      for (let i = 0; i < answer.length; i++) {
        if (input[i] !== answer[i]) {
          candidates.push(i);
        }
      }

      if (!candidates.length) {
        toast("Все буквы уже открыты");
        return;
      }

      const index = candidates[
        Math.floor(Math.random() * candidates.length)
      ];

      input[index] = answer[index];

      cursor = Math.min(
        index + 1,
        answer.length - 1
      );

      hintUsed.letter = true;

      state.coins -= HINT_COST;

      saveState();

      renderBoard();

      toast("💡 Буква открыта!");

    } else {
      hintUsed.association = true;

      state.coins -= HINT_COST;

      saveState();

      const text = $("hint-text");

      if (text) {
        text.textContent =
          "Ассоциация: " + associations;

        $("hint-panel").classList.remove("hidden");
      }

      toast("Ассоциация открыта!");
    }
  }

  /* ========================================
     GAME SCREEN
  ======================================== */

  function renderGame() {
    const daily = currentMode === "daily";

    const title = daily
      ? "СЛОВО ДНЯ"
      : `УРОВЕНЬ ${currentLevel}`;

    const attempts = getMaxAttempts();

    const timerHTML = currentMode === "timed"
      ? `
        <div class="timer-label">
          ⏱ <span id="timer-value">${timeLeft}</span>
        </div>
      `
      : "";

    return `
      <div class="page">

        <div class="game-top">

          <button class="back-button"
                  data-action="back">‹</button>

          <div class="daily-label">
            ${title}
          </div>

          <div class="game-level">
            <div class="coin-badge">
              <span class="coin-icon">●</span>
              ${state.coins}
            </div>
          </div>

          ${timerHTML}

        </div>

        <div class="game-layout">

          <div
            class="game-board"
            id="game-board"
            style="grid-template-columns:repeat(${answer.length},1fr)"
          ></div>

          <div class="hint-panel" id="hint-panel">
            <span class="hint-panel-icon">💡</span>

            <span class="hint-panel-text" id="hint-text">
              Сложно? Попробуй: ${escapeHTML(associations)}
            </span>

            <button
              class="hint-close"
              data-action="close-hint"
            >×</button>
          </div>

          <div class="keyboard" id="keyboard"></div>

          <div class="keyboard-actions">

            <button
              class="hint-button"
              data-action="letter-hint"
              aria-label="Открыть букву"
            >
              💡
              <span class="hint-cost">70 🟡</span>
            </button>

            <button
              class="hint-button"
              data-action="association-hint"
              aria-label="Ассоциация"
            >
              🧠
              <span class="hint-cost">70 🟡</span>
            </button>

            <button
              class="check-button"
              id="check-button"
              data-action="check"
              disabled
            >
              ПРОВЕРИТЬ
            </button>

          </div>

          <div class="game-footer">
            Попытка ${guesses.length + 1} из ${attempts}
          </div>

        </div>
      </div>
    `;
  }

  /* ========================================
     RULES
  ======================================== */

  function renderRules() {
    return `
      <div class="page">

        <div class="page-heading">
          <div>
            <h1>Правила игры</h1>
            <div class="page-subtitle">
              Как играть в Sara
            </div>
          </div>
        </div>

        <div class="info-card">
          <h3>🎯 Цель игры</h3>
          <p>
            Угадай загаданное русское слово за шесть попыток.
            Каждая попытка должна содержать столько же букв,
            сколько в загаданном слове.
          </p>
        </div>

        <div class="info-card">
          <h3>🎨 Что означают цвета?</h3>

          <div class="rules-row">
            <div class="rules-square green"></div>
            <div>
              <b>Зелёный</b><br>
              Буква стоит на правильном месте.
            </div>
          </div>

          <div class="rules-row">
            <div class="rules-square orange"></div>
            <div>
              <b>Оранжевый</b><br>
              Буква есть в слове, но в другом месте.
            </div>
          </div>

          <div class="rules-row">
            <div class="rules-square gray"></div>
            <div>
              <b>Серый</b><br>
              Такой буквы в слове нет.
            </div>
          </div>
        </div>

        <div class="info-card">
          <h3>💡 Подсказки</h3>
          <p>
            За 70 монет можно открыть случайную букву.
            Вторая подсказка за 70 монет показывает
            ассоциации с загаданным словом.
          </p>
        </div>

        <div class="info-card">
          <h3>🪙 Монеты</h3>
          <p>
            За победы выдаются монеты. Дополнительно
            можно открывать ежедневный сундук каждые 12 часов.
          </p>
        </div>

        <div class="info-card">
          <h3>🌟 Слово дня</h3>
          <p>
            Каждый день всем игрокам доступно одинаковое
            слово. Новое слово появляется при смене даты.
          </p>
        </div>

      </div>
    `;
  }

  /* ========================================
     STATISTICS
  ======================================== */

  function renderStats() {
    return `
      <div class="page">

        <div class="page-heading">
          <div>
            <h1>Статистика</h1>
            <div class="page-subtitle">
              Твои игровые результаты
            </div>
          </div>

          <span style="font-size:25px">🏆</span>
        </div>

        <div class="stats-grid">

          <div class="stat-card">
            <div class="stat-icon">🏆</div>
            <div class="stat-value">
              ${state.totalWins}
            </div>
            <div class="stat-label">
              Побед
            </div>
          </div>

          <div class="stat-card">
            <div class="stat-icon">🪙</div>
            <div class="stat-value">
              ${state.coins}
            </div>
            <div class="stat-label">
              Монет
            </div>
          </div>

          <div class="stat-card">
            <div class="stat-icon">🔥</div>
            <div class="stat-value">
              ${state.currentStreak}
            </div>
            <div class="stat-label">
              Текущая серия дней
            </div>
          </div>

          <div class="stat-card">
            <div class="stat-icon">⭐</div>
            <div class="stat-value">
              ${state.bestStreak}
            </div>
            <div class="stat-label">
              Лучшая серия дней
            </div>
          </div>

          <div class="stat-card">
            <div class="stat-icon">🧩</div>
            <div class="stat-value">
              ${state.completed.classic.length}
            </div>
            <div class="stat-label">
              Классические уровни
            </div>
          </div>

          <div class="stat-card">
            <div class="stat-icon">🔥</div>
            <div class="stat-value">
              ${state.completed.hard.length}
            </div>
            <div class="stat-label">
              Сложные уровни
            </div>
          </div>

        </div>

        <div class="section-title">
          ИГРОВАЯ АКТИВНОСТЬ
        </div>

        <div class="info-card">
          <h3>Всего попыток</h3>
          <p>${state.totalAttempts}</p>
        </div>

        <div class="info-card">
          <h3>Завершено уровней</h3>
          <p>${completedCount()}</p>
        </div>

      </div>
    `;
  }

  /* ========================================
     HISTORY
  ======================================== */

  function renderHistory() {
    let html = `
      <div class="page">

        <div class="page-heading">
          <div>
            <h1>История</h1>
            <div class="page-subtitle">
              Твои последние игры
            </div>
          </div>

          <span style="font-size:23px">◷</span>
        </div>
    `;

    if (!state.history.length) {
      html += `
        <div class="info-card">
          <h3>Пока нет сыгранных слов</h3>
          <p>
            Начни играть, и здесь появится история
            твоих побед и поражений.
          </p>
        </div>
      `;
    } else {
      state.history.forEach(item => {
        html += `
          <div class="history-item">

            <div>
              <div class="history-word">
                ${escapeHTML(item.word)}
                ${item.won ? "✓" : "×"}
              </div>

              <div class="history-meta">
                ${escapeHTML(item.date)}
                · ${item.attempts} попыток
              </div>
            </div>

            <div class="history-reward">
              ${item.won ? "+" + item.reward + " 🟡" : "0 🟡"}
            </div>

          </div>
        `;
      });
    }

    html += "</div>";

    return html;
  }

  /* ========================================
     PROFILE
  ======================================== */

  function getUserName() {
    const user = tg?.initDataUnsafe?.user;

    return user?.first_name || "Игрок Sara";
  }

  function renderProfile() {
    return `
      <div class="page">

        <div class="page-heading">
          <div>
            <h1>Профиль</h1>
            <div class="page-subtitle">
              Твой игровой аккаунт
            </div>
          </div>
        </div>

        <div class="profile-card">

          <div class="profile-avatar">👤</div>

          <div class="profile-name">
            ${escapeHTML(getUserName())}
          </div>

          <div class="profile-caption">
            Игрок Sara
          </div>

          <div class="section-title">
            ${state.coins} 🟡
          </div>

        </div>

        <div class="section-title">
          НАСТРОЙКИ
        </div>

        <div class="settings-list">

          <button
            class="settings-button"
            data-action="theme"
          >
            🎨 Сменить тему
            <span style="float:right">›</span>
            <div class="profile-caption">
              Сейчас: ${
                state.theme === "dark"
                  ? "Тёмная"
                  : "Светлая"
              }
            </div>
          </button>

          <button
            class="settings-button"
            data-action="sound"
          >
            ${state.sound ? "🔊" : "🔇"}
            Звук
            <span style="float:right">
              ${state.sound ? "Включён" : "Выключен"}
            </span>
          </button>

          <button
            class="settings-button"
            data-action="reset"
          >
            🔄 Сбросить прогресс
            <span style="float:right">›</span>
          </button>

        </div>

        <div class="section-title">
          ОБ ИГРЕ
        </div>

        <div class="info-card">
          <h3>Sara Word Game</h3>
          <p>Версия 2.0 · Игра в угадывание слов</p>
        </div>

      </div>
    `;
  }

  /* ========================================
     RENDER SCREEN
  ======================================== */

  function renderScreen() {
    const container = $("screen-content");

    if (!container) return;

    stopTimer();

    let html = "";

    switch (screen) {
      case "home":
        html = renderHome();
        break;

      case "levels":
        html = renderLevels();
        break;

      case "game":
        html = renderGame();
        break;

      case "rules":
        html = renderRules();
        break;

      case "stats":
        html = renderStats();
        break;

      case "history":
        html = renderHistory();
        break;

      case "profile":
        html = renderProfile();
        break;

      default:
        screen = "home";
        html = renderHome();
    }

    container.innerHTML = html;

    renderNavigation();
    updateHeader();

    if (screen === "game") {
      renderBoard();
      renderKeyboard();

      if (currentMode === "timed" && game && !game.finished) {
        startTimer();
      }
    }

    refreshChest();
  }

  /* ========================================
     MODE SELECTION
  ======================================== */

  function selectMode(mode) {
    currentMode = mode;

    if (mode === "daily") {
      if (state.dailyCompleted === dateKey()) {
        showModal(
          "🌟",
          "Слово дня пройдено",
          "Ты уже угадал сегодняшнее слово. Возвращайся завтра!",
          [
            {
              label: "На главную",
              action: closeModal
            }
          ]
        );

        return;
      }

      startGame(1);
      return;
    }

    navigate("levels");
  }

  /* ========================================
     SOUND
  ======================================== */

  function toggleSound() {
    state.sound = !state.sound;

    saveState();
    updateHeader();

    toast(
      state.sound
        ? "Звук включён"
        : "Звук выключен"
    );

    if (screen === "profile") {
      renderScreen();
    }
  }

  /* ========================================
     ACTION ROUTER
  ======================================== */

  function handleAction(action, element) {
    switch (action) {

      case "mode":
        selectMode(element.dataset.mode);
        break;

      case "level":
        startGame(Number(element.dataset.level));
        break;

      case "back":
        goBack();
        break;

      case "chest":
        openChest();
        break;

      case "theme":
        toggleTheme();
        break;

      case "sound":
        toggleSound();
        break;

      case "profile":
        navigate("profile");
        break;

      case "settings":
        navigate("profile");
        break;

      case "reset":
        confirmReset();
        break;

      case "letter":
        addLetter(element.dataset.letter);
        break;

      case "backspace":
        deleteLetter();
        break;

      case "cell":
        selectCell(Number(element.dataset.cell));
        break;

      case "check":
        checkWord();
        break;

      case "letter-hint":
        buyHint("letter");
        break;

      case "association-hint":
        buyHint("association");
        break;

      case "close-hint":
        $("hint-panel")?.classList.add("hidden");
        break;

      case "modal-close":
        closeModal();
        break;
    }
  }

  /* ========================================
     GLOBAL CLICK DELEGATION
  ======================================== */

  document.addEventListener("click", event => {
    const modalButton = event.target.closest("[data-modal-index]");

    if (modalButton && modalAction) {
      const index = Number(modalButton.dataset.modalIndex);

      const item = modalAction[index];

      if (item && typeof item.action === "function") {
        item.action();
      }

      return;
    }

    const navButton = event.target.closest("[data-screen]");

    if (navButton) {
      const target = navButton.dataset.screen;

      if (
        ["home", "rules", "stats", "history", "profile"].includes(target)
      ) {
        navigate(target);
      }

      return;
    }

    const button = event.target.closest("[data-action]");

    if (!button) return;

    if (button.disabled) return;

    handleAction(button.dataset.action, button);
  });

  /* ========================================
     PHYSICAL KEYBOARD
  ======================================== */

  document.addEventListener("keydown", event => {
    if (screen !== "game") return;

    if (!$("modal").classList.contains("hidden")) {
      return;
    }

    if (event.key === "Backspace") {
      deleteLetter();
      event.preventDefault();
      return;
    }

    if (event.key === "Enter") {
      checkWord();
      event.preventDefault();
      return;
    }

    const key = event.key.toLocaleUpperCase("ru-RU");

    if (/^[А-ЯЁ]$/.test(key)) {
      addLetter(key);
    }
  });

  /* ========================================
     MODAL BACKGROUND
  ======================================== */

  $("modal").addEventListener("click", event => {
    if (event.target === $("modal")) {
      closeModal();
    }
  });

  /* ========================================
     ERROR HANDLING
  ======================================== */

  window.addEventListener("error", event => {
    console.error("Sara error:", event.error || event.message);

    const errorBox = $("fatal-error");

    if (errorBox) {
      $("fatal-message").textContent =
        "Ошибка приложения: " +
        (event.message || "неизвестная ошибка");

      errorBox.classList.remove("hidden");
    }
  });

  window.addEventListener("unhandledrejection", event => {
    console.error("Sara promise error:", event.reason);
  });

  /* ========================================
     STARTUP
  ======================================== */

  function init() {
    try {
      state = normalizeState(state);

      applyTheme();

      updateHeader();

      renderScreen();

      loadCloudState();

      chestInterval = setInterval(() => {
        refreshChest();
      }, 1000);

      console.log("Sara initialized successfully");

    } catch (error) {
      console.error("Startup error:", error);

      $("fatal-message").textContent =
        error.message || "Не удалось запустить игру";

      $("fatal-error").classList.remove("hidden");
    }
  }

  init();

})();
