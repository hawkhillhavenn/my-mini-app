(() => {
  "use strict";

  // ==========================================
  // НАСТРОЙКИ
  // ==========================================

  const $ = id => document.getElementById(id);

  const STORAGE_KEY = "word_game_fixed_v3";
  const CHEST_TIME = 12 * 60 * 60 * 1000;
  const HINT_COST = 70;

  const tg = window.Telegram?.WebApp || null;

  if (tg) {
    try {
      tg.ready();
      tg.expand();
      tg.setBackgroundColor("#111111");
      tg.setHeaderColor("#111111");
    } catch (e) {
      console.warn("Telegram API:", e);
    }
  }

  // ==========================================
  // СЛОВА
  // ==========================================

  const WORDS = {
    classic: [
      ["КОТ", "питомец, усы, мурлыканье"],
      ["ЛЕС", "деревья, природа, чаща"],
      ["МАК", "цветок, красный, поле"],
      ["МОРЕ", "волны, пляж, соль"],
      ["ОКНО", "стекло, рама, подоконник"],
      ["ЗИМА", "снег, мороз, декабрь"],
      ["КНИГА", "страницы, читать, обложка"],
      ["ОБЛАКО", "небо, белое, плывёт"],
      ["РАДУГА", "цвета, дождь, небо"],
      ["КОМПАС", "север, стрелка, путь"],
      ["ПЛАНЕТА", "космос, орбита, Земля"],
      ["БАБОЧКА", "крылья, цветок, насекомое"],
      ["КОРАБЛЬ", "море, палуба, капитан"],
      ["ПОДАРОК", "праздник, упаковка, сюрприз"],
      ["САМОЛЕТ", "небо, крылья, полёт"]
    ],

    timed: [
      ["ДОМ", "крыша, стены, жильё"],
      ["МЯЧ", "спорт, круглый, игра"],
      ["САД", "деревья, яблоки, участок"],
      ["РЕКА", "течение, берег, вода"],
      ["ЛАМПА", "свет, абажур, стол"],
      ["МУЗЫКА", "звук, ноты, мелодия"],
      ["ЗВЕЗДЫ", "ночь, небо, сияние"],
      ["ВОКЗАЛ", "поезд, платформа, билет"],
      ["СНЕЖОК", "зима, белый, ком"],
      ["КАРМАН", "одежда, мелочь, хранить"],
      ["ФОНАРЬ", "улица, свет, столб"],
      ["ПАРУСА", "ветер, корабль, ткань"],
      ["МОЛОТОК", "гвоздь, инструмент, удар"],
      ["САМОКАТ", "колёса, дорога, транспорт"],
      ["ПРИЗРАК", "тайна, дух, ночь"]
    ],

    hard: [
      ["ГРОЗА", "молния, гром, ливень"],
      ["ШТОРМ", "волны, ветер, океан"],
      ["КРЫЛЬЯ", "полёт, птица, самолёт"],
      ["ЗАГАДКА", "тайна, вопрос, разгадка"],
      ["КРЕПОСТЬ", "стены, защита, башни"],
      ["ЛЕДНИК", "холод, гора, лёд"],
      ["МЕТЕОР", "космос, вспышка, небо"],
      ["ГОРИЗОНТ", "линия, даль, небо"],
      ["ОСТРОВ", "суша, вода, берег"],
      ["ПРИЗРАК", "дух, прозрачный, ночь"],
      ["ЛАБИРИНТ", "повороты, выход, путь"],
      ["ВОДОПАД", "скала, поток, высота"],
      ["ПЕРЕХОД", "дороги, движение, светофор"],
      ["ПОХОД", "дорога, открытия, путешествие"],
      ["ВПЕЧАТЛЕНИЕ", "эмоции, память, событие"]
    ]
  };

  const KEY_ROWS = [
    "ЙЦУКЕНГШЩЗХЪ",
    "ФЫВАПРОЛДЖЭ",
    "ЯЧСМИТЬБЮ"
  ];

  // ==========================================
  // СОСТОЯНИЕ
  // ==========================================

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
    history: []
  };

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function normalizeState(data) {
    const base = clone(DEFAULT_STATE);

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

  function loadLocal() {
    try {
      return normalizeState(
        JSON.parse(
          localStorage.getItem(STORAGE_KEY)
        )
      );
    } catch (e) {
      return clone(DEFAULT_STATE);
    }
  }

  let state = loadLocal();

  let mode = "classic";
  let level = 1;

  let puzzle = null;

  let guesses = [];
  let input = [];
  let cursor = 0;

  let keyboardStatus = {};

  let timer = null;
  let timeLeft = 60;

  let hintUsed = {
    letter: false,
    association: false
  };

  let currentScreen = "home";

  let toastTimer = null;

  let modalCallback = null;

  let cloudReady = false;

  // ==========================================
  // СОХРАНЕНИЕ
  // ==========================================

  function save() {
    state.updatedAt = Date.now();

    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(state)
      );
    } catch (e) {
      console.warn("Не удалось сохранить данные", e);
    }

    updateBalances();

    if (tg?.CloudStorage?.setItem) {
      try {
        tg.CloudStorage.setItem(
          STORAGE_KEY,
          JSON.stringify(state),
          error => {
            if (error) {
              console.warn("CloudStorage:", error);
            }
          }
        );
      } catch (e) {
        console.warn("CloudStorage недоступен", e);
      }
    }
  }

  function syncCloud() {
    if (!tg?.CloudStorage?.getItem) {
      cloudReady = true;
      return;
    }

    try {
      tg.CloudStorage.getItem(
        STORAGE_KEY,
        (error, value) => {
          if (!error && value) {
            try {
              const cloud = normalizeState(
                JSON.parse(value)
              );

              const localTime =
                Number(state.updatedAt || 0);

              const cloudTime =
                Number(cloud.updatedAt || 0);

              if (cloudTime > localTime) {
                state = cloud;

                try {
                  localStorage.setItem(
                    STORAGE_KEY,
                    JSON.stringify(state)
                  );
                } catch (_) {}
              }
            } catch (e) {
              console.warn("Ошибка чтения облака", e);
            }
          }

          cloudReady = true;

          save();
          renderEverything();
        }
      );
    } catch (e) {
      cloudReady = true;
    }
  }

  // ==========================================
  // УВЕДОМЛЕНИЯ
  // ==========================================

  function notify(message) {
    const element = $("toast");

    element.textContent = message;
    element.classList.add("show");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
      element.classList.remove("show");
    }, 2300);

    if (state.sound && tg?.HapticFeedback) {
      try {
        tg.HapticFeedback.impactOccurred("light");
      } catch (_) {}
    }
  }

  // ==========================================
  // НАВИГАЦИЯ
  // ==========================================

  function showScreen(name) {
    stopTimer();

    const screen = $(name + "-screen");

    if (!screen) {
      console.error("Экран не найден:", name);
      return;
    }

    document.querySelectorAll(".screen").forEach(el => {
      el.classList.remove("active");
    });

    screen.classList.add("active");

    currentScreen = name;

    $("bottom-nav").classList.toggle(
      "hidden",
      name === "game" || name === "levels"
    );

    document.querySelectorAll(".nav-button").forEach(btn => {
      btn.classList.toggle(
        "active",
        btn.dataset.screen === name
      );
    });

    if (name === "home") renderHome();
    if (name === "stats") renderStats();
    if (name === "history") renderHistory();
  }

  // ==========================================
  // БАЛАНС
  // ==========================================

  function updateBalances() {
    ["home-coins", "levels-coins", "game-coins"].forEach(id => {
      const el = $(id);

      if (el) {
        el.textContent = state.coins;
      }
    });
  }

  function changeCoins(amount) {
    state.coins = Math.max(
      0,
      state.coins + amount
    );

    save();
  }

  // ==========================================
  // ТЕМА
  // ==========================================

  function renderTheme() {
    document.body.classList.toggle(
      "light",
      state.theme === "light"
    );

    document.body.classList.toggle(
      "dark",
      state.theme === "dark"
    );

    if (tg) {
      try {
        tg.setHeaderColor(
          state.theme === "dark"
            ? "#111111"
            : "#f0eff5"
        );

        tg.setBackgroundColor(
          state.theme === "dark"
            ? "#111111"
            : "#f0eff5"
        );
      } catch (_) {}
    }
  }

  function toggleTheme() {
    state.theme =
      state.theme === "dark"
        ? "light"
        : "dark";

    save();
    renderTheme();

    notify(
      state.theme === "dark"
        ? "Тёмная тема включена"
        : "Светлая тема включена"
    );
  }

  // ==========================================
  // СУНДУК
  // ==========================================

  function renderChest() {
    const button = $("chest-button");

    const remaining =
      state.chestAt + CHEST_TIME - Date.now();

    if (remaining <= 0) {
      button.disabled = false;
      button.textContent = "ОТКРЫТЬ СУНДУК · +100";

      $("chest-status").textContent =
        "Бесплатно каждые 12 часов";

    } else {
      const h = Math.floor(
        remaining / 3600000
      );

      const m = Math.floor(
        remaining % 3600000 / 60000
      );

      const s = Math.floor(
        remaining % 60000 / 1000
      );

      button.disabled = true;
      button.textContent = "СУНДУК ЗАКРЫТ";

      $("chest-status").textContent =
        `До следующего сундука: ${
          String(h).padStart(2, "0")
        }:${
          String(m).padStart(2, "0")
        }:${
          String(s).padStart(2, "0")
        }`;
    }
  }

  function openChest() {
    if (Date.now() - state.chestAt < CHEST_TIME) {
      notify("Сундук пока закрыт");
      return;
    }

    state.chestAt = Date.now();
    changeCoins(100);

    renderChest();

    notify("🎁 Получено 100 монет!");
  }

  // ==========================================
  // ГЛАВНЫЙ ЭКРАН
  // ==========================================

  function countCompleted() {
    return (
      state.completed.classic.length +
      state.completed.timed.length +
      state.completed.hard.length +
      (state.dailyCompleted ? 1 : 0)
    );
  }

  function renderHome() {
    updateBalances();
    renderChest();

    const total = countCompleted();

    $("home-progress").textContent = total;

    $("progress-fill").style.width =
      Math.min(100, total / 45 * 100) + "%";

    if (tg?.initDataUnsafe?.user) {
      const user = tg.initDataUnsafe.user;

      $("profile-name").textContent =
        user.first_name || "Игрок";
    }
  }

  // ==========================================
  // ВЫБОР РЕЖИМА
  // ==========================================

  function chooseMode(selectedMode) {
    mode = selectedMode;

    if (mode === "daily") {
      if (state.dailyCompleted === getDateKey()) {
        showModal(
          "🌟",
          "Слово дня пройдено",
          "Приходи завтра за новым словом!",
          [
            {
              label: "Понятно",
              action: closeModal
            }
          ]
        );

        return;
      }

      startLevel(1);
      return;
    }

    renderLevels();
    showScreen("levels");
  }

  // ==========================================
  // УРОВНИ
  // ==========================================

  function renderLevels() {
    $("levels-title").textContent =
      mode === "classic"
        ? "Классические слова"
        : mode === "timed"
          ? "Слова на время"
          : "Сложные слова";

    const container = $("levels-grid");

    container.innerHTML = "";

    const unlocked = state.progress[mode] || 1;

    const pool = WORDS[mode];

    for (let i = 1; i <= 30; i++) {
      const row = document.createElement("div");

      row.className = "level-row";

      const length = pool[(i - 1) % pool.length][0].length;

      const number = document.createElement("div");

      number.className = "level-number";

      number.innerHTML = `
        <strong>${length}</strong>
        <small>Букв</small>
      `;

      const options = document.createElement("div");

      options.className = "level-options";

      const button = document.createElement("button");

      button.className = "level-option";

      const completed =
        state.completed[mode].includes(i);

      const open = i <= unlocked;

      if (completed) {
        button.classList.add("completed");
      } else if (open) {
        button.classList.add("open");
      }

      button.disabled = !open;

      button.innerHTML = `
        <span>
          ${mode === "hard"
            ? "Сложные слова"
            : "Обычные слова"}
        </span>
        <span>${completed ? "✓" : open ? "›" : "🔒"}</span>
      `;

      button.addEventListener("click", () => {
        startLevel(i);
      });

      options.appendChild(button);

      row.appendChild(number);
      row.appendChild(options);

      container.appendChild(row);
    }

    updateBalances();
  }

  // ==========================================
  // ЕЖЕДНЕВНОЕ СЛОВО
  // ==========================================

  function getDateKey() {
    const d = new Date();

    return [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0")
    ].join("-");
  }

  function getDailyPuzzle() {
    const date = getDateKey();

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

  // ==========================================
  // ПОЛУЧЕНИЕ СЛОВА
  // ==========================================

  function getPuzzle(selectedMode, selectedLevel) {
    if (selectedMode === "daily") {
      return getDailyPuzzle();
    }

    const pool = WORDS[selectedMode];

    return pool[
      (selectedLevel - 1) % pool.length
    ];
  }

  // ==========================================
  // ЗАПУСК ИГРЫ
  // ==========================================

  function startLevel(selectedLevel) {
    level = selectedLevel;

    puzzle = getPuzzle(mode, level);

    guesses = [];

    input = Array(puzzle[0].length).fill("");

    cursor = 0;

    keyboardStatus = {};

    hintUsed = {
      letter: false,
      association: false
    };

    timeLeft = 60;

    $("hint-text").textContent =
      "Сложно? Попробуйте: " + puzzle[1];

    $("hint-text").parentElement.classList.remove(
      "hidden"
    );

    $("game-level").textContent =
      mode === "daily"
        ? "Слово дня"
        : `Уровень ${level}`;

    $("timer-box").classList.toggle(
      "hidden",
      mode !== "timed"
    );

    renderBoard();
    renderKeyboard();

    updateBalances();

    showScreen("game");

    if (mode === "timed") {
      startTimer();
    }
  }

  // ==========================================
  // ТАЙМЕР
  // ==========================================

  function startTimer() {
    stopTimer();

    $("timer-value").textContent = timeLeft;

    timer = setInterval(() => {
      timeLeft--;

      $("timer-value").textContent = timeLeft;

      if (timeLeft <= 0) {
        stopTimer();
        finishLoss("Время вышло!");
      }
    }, 1000);
  }

  function stopTimer() {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  }

  // ==========================================
  // ИГРОВОЕ ПОЛЕ
  // ==========================================

  function maxAttempts() {
    return mode === "hard" ? 5 : 6;
  }

  function renderBoard() {
    if (!puzzle) return;

    const board = $("game-board");

    const word = [...puzzle[0]];

    const length = word.length;

    const rows = maxAttempts();

    board.style.gridTemplateColumns =
      `repeat(${length}, minmax(0, 1fr))`;

    board.innerHTML = "";

    for (let r = 0; r < rows; r++) {
      const guess = guesses[r];

      for (let c = 0; c < length; c++) {
        const tile = document.createElement("button");

        tile.type = "button";
        tile.className = "tile";

        if (guess) {
          tile.textContent = guess.letters[c];

          tile.classList.add(
            guess.result[c]
          );

        } else if (r === guesses.length) {
          tile.textContent = input[c] || "";

          if (c === cursor) {
            tile.classList.add("active-cell");
          }

          tile.addEventListener("click", () => {
            cursor = c;
            renderBoard();
          });
        }

        board.appendChild(tile);
      }
    }

    $("check-button").disabled =
      !input.every(Boolean) ||
      guesses.length >= rows;
  }

  // ==========================================
  // КЛАВИАТУРА
  // ==========================================

  function renderKeyboard() {
    const container = $("keyboard");

    container.innerHTML = "";

    KEY_ROWS.forEach(letters => {
      const row = document.createElement("div");

      row.className = "key-row";

      [...letters].forEach(letter => {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "key";
        button.textContent = letter;

        if (keyboardStatus[letter]) {
          button.classList.add(
            "known-" + keyboardStatus[letter]
          );
        }

        button.addEventListener("click", () => {
          addLetter(letter);
        });

        row.appendChild(button);
      });

      if (letters === KEY_ROWS[2]) {
        const back = document.createElement("button");

        back.type = "button";
        back.className = "key backspace";
        back.textContent = "⌫";

        back.addEventListener("click", removeLetter);

        row.appendChild(back);
      }

      container.appendChild(row);
    });
  }

  // ==========================================
  // ВВОД
  // ==========================================

  function addLetter(letter) {
    if (!puzzle || guesses.length >= maxAttempts()) {
      return;
    }

    if (cursor >= input.length) {
      return;
    }

    input[cursor] = letter;

    if (cursor < input.length - 1) {
      cursor++;
    }

    renderBoard();
  }

  function removeLetter() {
    if (!puzzle) return;

    if (cursor > 0 && input[cursor] === "") {
      cursor--;
    }

    input[cursor] = "";

    renderBoard();
  }

  // ==========================================
  // ПРОВЕРКА ПОВТОРЯЮЩИХСЯ БУКВ
  // ==========================================

  function evaluateGuess(guess, answer) {
    const g = [...guess];
    const a = [...answer];

    const result = Array(g.length).fill("absent");

    const remaining = {};

    // Сначала точные совпадения

    for (let i = 0; i < a.length; i++) {
      if (g[i] === a[i]) {
        result[i] = "correct";
      } else {
        remaining[a[i]] =
          (remaining[a[i]] || 0) + 1;
      }
    }

    // Потом совпадения в другом месте

    for (let i = 0; i < g.length; i++) {
      if (result[i] === "correct") {
        continue;
      }

      if (remaining[g[i]] > 0) {
        result[i] = "present";
        remaining[g[i]]--;
      }
    }

    return result;
  }

  // ==========================================
  // ОБНОВЛЕНИЕ КЛАВИАТУРЫ
  // ==========================================

  function updateKeyboard(letters, results) {
    const priority = {
      absent: 1,
      present: 2,
      correct: 3
    };

    letters.forEach((letter, index) => {
      const next = results[index];
      const old = keyboardStatus[letter];

      if (
        !old ||
        priority[next] > priority[old]
      ) {
        keyboardStatus[letter] = next;
      }
    });
  }

  // ==========================================
  // ПРОВЕРИТЬ
  // ==========================================

  function checkGuess() {
    if (!puzzle) return;

    if (!input.every(Boolean)) {
      notify("Заполни все клетки!");
      return;
    }

    const word = input.join("");

    const answer = puzzle[0];

    const results = evaluateGuess(
      word,
      answer
    );

    guesses.push({
      letters: [...input],
      result: results
    });

    updateKeyboard(
      [...word],
      results
    );

    const won = results.every(
      item => item === "correct"
    );

    input = Array(answer.length).fill("");
    cursor = 0;

    renderBoard();
    renderKeyboard();

    if (won) {
      winLevel();
      return;
    }

    if (guesses.length >= maxAttempts()) {
      finishLoss("Попытки закончились!");
    }
  }

  // ==========================================
  // ПОБЕДА
  // ==========================================

  function winLevel() {
    stopTimer();

    const reward = Math.min(
      100,
      30 +
      Math.max(0, puzzle[0].length - 3) * 10 +
      (mode === "hard" ? 15 : 0)
    );

    let alreadyCompleted = false;

    if (mode === "daily") {
      alreadyCompleted =
        state.dailyCompleted === getDateKey();

      state.dailyCompleted = getDateKey();

    } else {
      alreadyCompleted =
        state.completed[mode].includes(level);

      if (!alreadyCompleted) {
        state.completed[mode].push(level);
      }

      if (level >= state.progress[mode]) {
        state.progress[mode] = level + 1;
      }
    }

    if (!alreadyCompleted) {
      changeCoins(reward);

      state.history.unshift({
        word: puzzle[0],
        mode,
        level,
        reward,
        date: new Date().toLocaleString("ru-RU")
      });

      state.history =
        state.history.slice(0, 100);
    }

    save();

    showModal(
      "🎉",
      "Поздравляем!",
      `Ты угадал слово ${puzzle[0]}! ${
        alreadyCompleted
          ? ""
          : `Награда: +${reward} монет.`
      }`,
      [
        {
          label: mode === "daily"
            ? "В меню"
            : "Следующий уровень",

          action: () => {
            closeModal();

            if (mode === "daily") {
              showScreen("home");
            } else {
              startLevel(level + 1);
            }
          }
        },

        {
          label: "Главная",
          secondary: true,
          action: () => {
            closeModal();
            showScreen("home");
          }
        }
      ]
    );
  }

  // ==========================================
  // ПОРАЖЕНИЕ
  // ==========================================

  function finishLoss(reason) {
    stopTimer();

    showModal(
      "😔",
      "Не получилось!",
      `${reason} Правильное слово: ${puzzle[0]}`,
      [
        {
          label: "Попробовать ещё раз",

          action: () => {
            closeModal();
            startLevel(level);
          }
        },

        {
          label: "В меню",
          secondary: true,

          action: () => {
            closeModal();
            showScreen("home");
          }
        }
      ]
    );
  }

  // ==========================================
  // ПОДСКАЗКИ
  // ==========================================

  function buyHint(type) {
    if (!puzzle) return;

    if (guesses.length >= maxAttempts()) {
      notify("Уровень уже завершён");
      return;
    }

    if (hintUsed[type]) {
      notify("Эта подсказка уже использована");
      return;
    }

    if (state.coins < HINT_COST) {
      notify("Недостаточно монет! Нужно 70");
      return;
    }

    if (type === "letter") {
      const candidates = [];

      for (let i = 0; i < puzzle[0].length; i++) {
        if (input[i] !== puzzle[0][i]) {
          candidates.push(i);
        }
      }

      if (!candidates.length) {
        notify("Все буквы уже открыты");
        return;
      }

      const index = candidates[
        Math.floor(Math.random() * candidates.length)
      ];

      input[index] = puzzle[0][index];

      cursor = Math.min(
        index + 1,
        input.length - 1
      );

      hintUsed.letter = true;

      changeCoins(-HINT_COST);

      renderBoard();

      notify("💡 Буква открыта!");

    } else {
      hintUsed.association = true;

      changeCoins(-HINT_COST);

      $("hint-text").textContent =
        "Ассоциация: " + puzzle[1];

      $("hint-text").parentElement.classList.remove(
        "hidden"
      );

      notify("Подсказка открыта!");
    }
  }

  // ==========================================
  // МОДАЛЬНЫЕ ОКНА
  // ==========================================

  function showModal(
    icon,
    title,
    message,
    actions
  ) {
    $("modal-icon").textContent = icon;
    $("modal-title").textContent = title;
    $("modal-message").textContent = message;

    const container = $("modal-actions");

    container.innerHTML = "";

    actions.forEach(item => {
      const button = document.createElement("button");

      button.type = "button";
      button.textContent = item.label;

      if (item.secondary) {
        button.classList.add("secondary");
      }

      button.addEventListener("click", () => {
        if (typeof item.action === "function") {
          item.action();
        }
      });

      container.appendChild(button);
    });

    $("modal").classList.remove("hidden");
  }

  function closeModal() {
    $("modal").classList.add("hidden");
  }

  // ==========================================
  // СТАТИСТИКА
  // ==========================================

  function renderStats() {
    $("stat-levels").textContent = countCompleted();

    $("stat-coins").textContent = state.coins;

    $("stat-classic").textContent =
      state.completed.classic.length;

    $("stat-hard").textContent =
      state.completed.hard.length;
  }

  // ==========================================
  // ИСТОРИЯ
  // ==========================================

  function renderHistory() {
    const container = $("history-list");

    container.innerHTML = "";

    if (!state.history.length) {
      const empty = document.createElement("div");

      empty.className = "info-card";
      empty.textContent =
        "Здесь появятся пройденные тобой уровни.";

      container.appendChild(empty);
      return;
    }

    state.history.forEach(item => {
      const element = document.createElement("div");

      element.className = "history-item";

      const left = document.createElement("div");

      const title = document.createElement("b");

      title.textContent = item.word;

      const date = document.createElement("small");

      date.textContent = item.date;

      const right = document.createElement("b");

      right.textContent = "+" + item.reward + " 🟡";

      left.appendChild(title);
      left.appendChild(document.createElement("br"));
      left.appendChild(date);

      element.appendChild(left);
      element.appendChild(right);

      container.appendChild(element);
    });
  }

  // ==========================================
  // НАСТРОЙКИ ИГРЫ
  // ==========================================

  function showSettings() {
    showModal(
      "⚙️",
      "Настройки игры",
      "Управление игровыми настройками.",
      [
        {
          label: state.sound
            ? "Выключить звук"
            : "Включить звук",

          action: () => {
            state.sound = !state.sound;
            save();
            closeModal();
            notify("Настройки сохранены");
          }
        },

        {
          label: "Закрыть",
          secondary: true,
          action: closeModal
        }
      ]
    );
  }

  // ==========================================
  // СБРОС ПРОГРЕССА
  // ==========================================

  function resetProgress() {
    showModal(
      "⚠️",
      "Сбросить прогресс?",
      "Все уровни, монеты и история будут удалены. Это действие нельзя отменить.",
      [
        {
          label: "Да, сбросить",

          action: () => {
            state = clone(DEFAULT_STATE);

            save();
            renderEverything();

            closeModal();
            showScreen("home");

            notify("Прогресс сброшен");
          }
        },

        {
          label: "Отмена",
          secondary: true,
          action: closeModal
        }
      ]
    );
  }

  // ==========================================
  // ОБРАБОТЧИКИ СОБЫТИЙ
  // ==========================================

  // Выбор режимов

  document.querySelectorAll(".mode-card").forEach(button => {
    button.addEventListener("click", () => {
      chooseMode(button.dataset.mode);
    });
  });

  // Нижняя навигация

  document.querySelectorAll(".nav-button").forEach(button => {
    button.addEventListener("click", () => {
      showScreen(button.dataset.screen);
    });
  });

  // Назад

  document.querySelectorAll("[data-back]").forEach(button => {
    button.addEventListener("click", () => {
      showScreen(button.dataset.back);
    });
  });

  $("game-back").addEventListener("click", () => {
    stopTimer();

    if (mode === "daily") {
      showScreen("home");
    } else {
      renderLevels();
      showScreen("levels");
    }
  });

  // Сундук

  $("chest-button").addEventListener(
    "click",
    openChest
  );

  // Тема

  $("theme-button").addEventListener(
    "click",
    toggleTheme
  );

  // Звук

  $("sound-button").addEventListener("click", () => {
    state.sound = !state.sound;

    save();

    $("sound-button").textContent =
      state.sound ? "🔊" : "🔇";

    notify(
      state.sound
        ? "Звук включён"
        : "Звук выключен"
    );
  });

  // Игра

  $("check-button").addEventListener(
    "click",
    checkGuess
  );

  $("letter-hint").addEventListener(
    "click",
    () => buyHint("letter")
  );

  $("association-hint").addEventListener(
    "click",
    () => buyHint("association")
  );

  $("hint-close").addEventListener("click", () => {
    $("hint-text").parentElement.classList.add(
      "hidden"
    );
  });

  // Настройки

  $("settings-button").addEventListener(
    "click",
    showSettings
  );

  $("game-add-coins").addEventListener(
    "click",
    () => {
      notify("Монеты можно получить за сундук и уровни");
    }
  );

  // Сброс

  $("reset-button").addEventListener(
    "click",
    resetProgress
  );

  // Закрытие модального окна при нажатии на фон

  $("modal").addEventListener("click", event => {
    if (event.target === $("modal")) {
      closeModal();
    }
  });

  // ==========================================
  // ФИЗИЧЕСКАЯ КЛАВИАТУРА
  // ==========================================

  document.addEventListener("keydown", event => {
    if (
      currentScreen !== "game" ||
      !$("modal").classList.contains("hidden")
    ) {
      return;
    }

    if (event.key === "Backspace") {
      removeLetter();
      event.preventDefault();
      return;
    }

    if (event.key === "Enter") {
      checkGuess();
      event.preventDefault();
      return;
    }

    const key = event.key.toLocaleUpperCase("ru-RU");

    if (/^[А-ЯЁ]$/.test(key)) {
      addLetter(key);
    }
  });

  // ==========================================
  // ОБНОВЛЕНИЕ ИНТЕРФЕЙСА
  // ==========================================

  function renderEverything() {
    renderTheme();

    renderHome();

    updateBalances();

    renderStats();

    renderHistory();

    $("sound-button").textContent =
      state.sound ? "🔊" : "🔇";
  }

  // ==========================================
  // ЗАПУСК
  // ==========================================

  renderEverything();

  showScreen("home");

  syncCloud();

  setInterval(() => {
    renderChest();
  }, 1000);

  window.addEventListener("pagehide", save);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      save();
    }
  });

})();