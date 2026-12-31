(() => {
  "use strict";

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];

  const STORAGE_KEY = "slovo_tma_save_v1";
  const CHEST_INTERVAL = 12 * 60 * 60 * 1000;
  const HINT_COST = 70;

  const ROWS = [
    "ЙЦУКЕНГШЩЗХЪ",
    "ФЫВАПРОЛДЖЭ",
    "ЯЧСМИТЬБЮ"
  ];

  // БАЗА СЛОВ

  const WORDS = {
    classic: [
      { word: "КОТ", associations: "питомец, усы, мурлыканье" },
      { word: "ЛЕС", associations: "деревья, чаща, природа" },
      { word: "МАК", associations: "цветок, красный, поле" },
      { word: "МОРЕ", associations: "волны, пляж, соль" },
      { word: "ОКНО", associations: "стекло, рама, подоконник" },
      { word: "ЗИМА", associations: "снег, мороз, декабрь" },
      { word: "КНИГА", associations: "страницы, читать, обложка" },
      { word: "ОБЛАКО", associations: "небо, белое, плывёт" },
      { word: "РАДУГА", associations: "цвета, дождь, небо" },
      { word: "КОМПАС", associations: "север, стрелка, путь" },
      { word: "ПЛАНЕТА", associations: "космос, орбита, Земля" },
      { word: "БАБОЧКА", associations: "крылья, цветок, насекомое" },
      { word: "КОРАБЛЬ", associations: "море, палуба, капитан" },
      { word: "ПОДАРОК", associations: "праздник, упаковка, сюрприз" },
      { word: "САМОЛЕТ", associations: "небо, крылья, полёт" }
    ],

    timed: [
      { word: "ДОМ", associations: "крыша, стены, жильё" },
      { word: "МЯЧ", associations: "спорт, круглый, игра" },
      { word: "САД", associations: "деревья, яблоки, участок" },
      { word: "РЕКА", associations: "течение, берег, вода" },
      { word: "ЛАМПА", associations: "свет, абажур, стол" },
      { word: "МУЗЫКА", associations: "звук, ноты, мелодия" },
      { word: "ЗВЕЗДЫ", associations: "ночь, небо, сияние" },
      { word: "ВОКЗАЛ", associations: "поезд, платформа, билет" },
      { word: "СНЕЖОК", associations: "зима, белый, ком" },
      { word: "КАРМАН", associations: "одежда, мелочь, хранить" },
      { word: "ФОНАРЬ", associations: "улица, свет, столб" },
      { word: "ПАРУСА", associations: "ветер, корабль, ткань" },
      { word: "МОЛОТОК", associations: "гвоздь, инструмент, удар" },
      { word: "САМОКАТ", associations: "педали, колёса, дорога" },
      { word: "ПРИЗРАК", associations: "тайна, риск, ночь" }
    ],

    hard: [
      { word: "ГРОЗА", associations: "молния, гром, ливень" },
      { word: "ШТОРМ", associations: "волны, ветер, океан" },
      { word: "КРЫЛЬЯ", associations: "полёт, птица, самолёт" },
      { word: "ЗАГАДКА", associations: "тайна, вопрос, разгадка" },
      { word: "КРЕПОСТЬ", associations: "стены, защита, башни" },
      { word: "ЛЕДНИК", associations: "холод, гора, лёд" },
      { word: "МЕТЕОР", associations: "космос, вспышка, небо" },
      { word: "ГОРИЗОНТ", associations: "линия, даль, небо" },
      { word: "ОСТРОВ", associations: "суша, вода, берег" },
      { word: "ЗВЕЗДЫ", associations: "небо, созвездие, сияние" },
      { word: "ПРИЗРАК", associations: "дух, прозрачный, ночь" },
      { word: "ЛАБИРИНТ", associations: "повороты, выход, запутанный путь" },
      { word: "ВОДОПАД", associations: "скала, поток, высота" },
      { word: "ПЕРЕХОД", associations: "дороги, движение, светофор" },
      { word: "ПОХОД", associations: "дорога, страны, открытия" }
    ]
  };

  // СОХРАНЕНИЕ

  const defaultState = {
    coins: 150,
    theme: "dark",

    progress: {
      classic: 1,
      timed: 1,
      daily: 1,
      hard: 1
    },

    completed: {
      classic: [],
      timed: [],
      daily: [],
      hard: []
    },

    chestAt: 0
  };

  function structuredCloneSafe(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);

      if (!raw) {
        return structuredCloneSafe(defaultState);
      }

      const parsed = JSON.parse(raw);

      return {
        ...structuredCloneSafe(defaultState),
        ...parsed,

        progress: {
          ...defaultState.progress,
          ...(parsed.progress || {})
        },

        completed: {
          ...defaultState.completed,
          ...(parsed.completed || {})
        }
      };

    } catch (_) {
      return structuredCloneSafe(defaultState);
    }
  }

  let state = loadState();

  function saveState() {
    state.updatedAt = Date.now();

    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(state)
      );

      localStorage.setItem(
        STORAGE_KEY + "_updated",
        String(state.updatedAt)
      );

    } catch (_) {}

    // СИНХРОНИЗАЦИЯ TELEGRAM CLOUD STORAGE

    if (
      tg &&
      tg.CloudStorage &&
      typeof tg.CloudStorage.setItem === "function"
    ) {
      try {
        tg.CloudStorage.setItem(
          STORAGE_KEY,
          JSON.stringify(state),
          () => {}
        );
      } catch (_) {}
    }

    updateBalances();
  }

  // TELEGRAM WEB APP

  const tg =
    window.Telegram &&
    window.Telegram.WebApp
      ? window.Telegram.WebApp
      : null;

  if (tg) {
    try {
      tg.ready();
      tg.expand();
    } catch (_) {}

    try {
      tg.setHeaderColor(
        state.theme === "dark"
          ? "#121212"
          : "#f4f4f7"
      );
    } catch (_) {}
  }

  // ИГРОВЫЕ ПЕРЕМЕННЫЕ

  let currentMode = "classic";
  let currentLevel = 1;

  let currentPuzzle = null;

  let guesses = [];
  let activeRow = 0;
  let input = "";

  let keyboardStatus = {};

  let hintCount = 0;
  let hintTextVisible = true;

  let timerInterval = null;
  let timeLeft = 60;

  let toastTimer = null;

  // БАЛАНС

  function updateBalances() {
    [
      "#home-coins",
      "#levels-coins",
      "#game-coins"
    ].forEach(selector => {
      const element = $(selector);

      if (element) {
        element.textContent = state.coins;
      }
    });
  }

  // ПЕРЕКЛЮЧЕНИЕ ЭКРАНОВ

  function showScreen(name) {
    $$(".screen").forEach(screen => {
      screen.classList.remove("active");
    });

    $(`#${name}-screen`).classList.add("active");

    if (name !== "game") {
      stopTimer();
    }
  }

  // УВЕДОМЛЕНИЯ

  function toast(message) {
    const element = $("#toast");

    element.textContent = message;
    element.classList.add("show");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
      element.classList.remove("show");
    }, 2300);
  }

  // ТЕМА

  function renderTheme() {
    document.body.classList.toggle(
      "dark",
      state.theme === "dark"
    );

    document.body.classList.toggle(
      "light",
      state.theme === "light"
    );

    $("#theme-toggle").textContent =
      state.theme === "dark" ? "☀" : "☾";

    if (tg) {
      try {
        tg.setHeaderColor(
          state.theme === "dark"
            ? "#121212"
            : "#f4f4f7"
        );
      } catch (_) {}
    }
  }

  // ЕЖЕДНЕВНЫЙ СУНДУК

  function renderChest() {
    const remaining =
      state.chestAt +
      CHEST_INTERVAL -
      Date.now();

    const button = $("#chest-button");

    if (remaining <= 0) {
      $("#chest-status").textContent =
        "Забери 100 монет";

      button.textContent = "Открыть";
      button.disabled = false;

    } else {
      const hours = Math.floor(
        remaining / 3600000
      );

      const minutes = Math.floor(
        (remaining % 3600000) / 60000
      );

      const seconds = Math.floor(
        (remaining % 60000) / 1000
      );

      $("#chest-status").textContent =
        `Следующий сундук через ${
          String(hours).padStart(2, "0")
        }:${
          String(minutes).padStart(2, "0")
        }:${
          String(seconds).padStart(2, "0")
        }`;

      button.textContent = "Закрыт";
      button.disabled = true;
    }
  }

  function openChest() {
    if (
      Date.now() - state.chestAt <
      CHEST_INTERVAL
    ) {
      return;
    }

    state.chestAt = Date.now();
    state.coins += 100;

    saveState();
    renderChest();

    toast("Сундук открыт: +100 монет!");
  }

  // РЕЖИМЫ

  function modeTitle(mode) {
    return {
      classic: "КЛАССИКА",
      timed: "НА ВРЕМЯ",
      daily: "ЕЖЕДНЕВНЫЙ ВЫЗОВ",
      hard: "СЛОЖНЫЙ"
    }[mode];
  }

  // ЕЖЕДНЕВНОЕ СЛОВО

  function getDailyPuzzle() {
    const date = new Date();

    const dayNumber = Math.floor(
      Date.UTC(
        date.getFullYear(),
        date.getMonth(),
        date.getDate()
      ) / 86400000
    );

    const pool = [
      ...WORDS.classic,
      ...WORDS.timed,
      ...WORDS.hard
    ];

    return pool[
      (dayNumber * 17 + 11) % pool.length
    ];
  }

  // ВЫБОР СЛОВА

  function puzzleFor(mode, level) {
    if (mode === "daily") {
      return getDailyPuzzle();
    }

    const pool = WORDS[mode];

    return pool[
      (level - 1) % pool.length
    ];
  }

  // ЭКРАН УРОВНЕЙ

  function renderLevels() {
    $("#levels-mode-label").textContent =
      modeTitle(currentMode);

    const grid = $("#levels-grid");

    grid.innerHTML = "";

    const unlocked = Math.max(
      1,
      Number(state.progress[currentMode] || 1)
    );

    for (let i = 1; i <= 40; i++) {
      const button = document.createElement("button");

      const done =
        state.completed[currentMode].includes(i);

      button.className =
        "level-cell" +
        (done ? " done" : "") +
        (i === unlocked ? " current" : "") +
        (i > unlocked ? " locked" : "");

      button.textContent =
        i > unlocked
          ? "🔒"
          : done
            ? "✓"
            : i;

      button.disabled = i > unlocked;

      button.addEventListener("click", () => {
        startLevel(i);
      });

      grid.appendChild(button);
    }

    updateBalances();
  }

  // ЗАПУСК УРОВНЯ

  function startLevel(level) {
    currentLevel = level;

    currentPuzzle = puzzleFor(
      currentMode,
      level
    );

    guesses = [];
    activeRow = 0;
    input = "";

    keyboardStatus = {};

    hintCount = 0;
    hintTextVisible = true;

    timeLeft = 60;

    $("#hint-text").textContent =
      `Сложно? Попробуйте: ${
        currentPuzzle.associations
      }`;

    $("#hint-text").parentElement.classList.remove(
      "hidden"
    );

    $("#timer-wrap").classList.toggle(
      "hidden",
      currentMode !== "timed"
    );

    $("#game-level-label").textContent =
      currentMode === "daily"
        ? "Вызов дня"
        : `Уровень ${level}`;

    renderBoard();
    renderKeyboard();

    updateBalances();

    showScreen("game");

    if (currentMode === "timed") {
      startTimer();
    }
  }

  // ТАЙМЕР

  function startTimer() {
    stopTimer();

    $("#timer-value").textContent = timeLeft;

    timerInterval = setInterval(() => {
      timeLeft--;

      $("#timer-value").textContent =
        timeLeft;

      if (timeLeft <= 0) {
        stopTimer();

        finishLoss("Время вышло!");
      }

    }, 1000);
  }

  function stopTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
    }

    timerInterval = null;
  }

  // ИГРОВОЕ ПОЛЕ

  function renderBoard() {
    const board = $("#game-board");

    const wordLength =
      [...currentPuzzle.word].length;

    const maxRows =
      currentMode === "hard" ? 5 : 6;

    board.style.gridTemplateColumns =
      `repeat(${wordLength}, minmax(0, 1fr))`;

    board.innerHTML = "";

    for (let r = 0; r < maxRows; r++) {
      const guess = guesses[r];

      for (let c = 0; c < wordLength; c++) {
        const tile =
          document.createElement("button");

        tile.type = "button";
        tile.className = "tile";

        if (guess) {
          tile.textContent = guess.letters[c];

          tile.classList.add(
            guess.result[c]
          );

        } else if (r === activeRow) {
          tile.textContent =
            [...input][c] || "";

          if (c === [...input].length) {
            tile.classList.add("active-cell");
          }

          tile.addEventListener("click", () => {
            input = [...input]
              .slice(0, c)
              .join("");

            renderBoard();
          });
        }

        board.appendChild(tile);
      }
    }

    $("#check-button").disabled =
      [...input].length !== wordLength ||
      activeRow >= maxRows;
  }

  // ЭКРАННАЯ КЛАВИАТУРА

  function renderKeyboard() {
    const keyboard = $("#keyboard");

    keyboard.innerHTML = "";

    ROWS.forEach((letters, rowIndex) => {
      const row = document.createElement("div");

      row.className = "key-row";

      [...letters].forEach(letter => {
        const key =
          document.createElement("button");

        key.className = "key";
        key.textContent = letter;

        if (keyboardStatus[letter]) {
          key.classList.add(
            `known-${keyboardStatus[letter]}`
          );
        }

        key.addEventListener("click", () => {
          addLetter(letter);
        });

        row.appendChild(key);
      });

      if (rowIndex === 2) {
        const back =
          document.createElement("button");

        back.className = "key backspace";
        back.textContent = "⌫";

        back.setAttribute(
          "aria-label",
          "Стереть букву"
        );

        back.addEventListener(
          "click",
          removeLetter
        );

        row.appendChild(back);
      }

      keyboard.appendChild(row);
    });
  }

  // ВВОД БУКВ

  function addLetter(letter) {
    const length =
      [...currentPuzzle.word].length;

    const maxRows =
      currentMode === "hard" ? 5 : 6;

    if (
      activeRow >= maxRows ||
      [...input].length >= length
    ) {
      return;
    }

    input += letter;

    renderBoard();
  }

  function removeLetter() {
    input = [...input]
      .slice(0, -1)
      .join("");

    renderBoard();
  }

  // ПРОВЕРКА ПОВТОРЯЮЩИХСЯ БУКВ

  function evaluateGuess(guess, answer) {
    const g = [...guess];
    const a = [...answer];

    const result =
      Array(g.length).fill("absent");

    const remaining = {};

    // Сначала проверяем буквы на своих местах

    for (let i = 0; i < a.length; i++) {
      if (g[i] === a[i]) {
        result[i] = "correct";

      } else {
        remaining[a[i]] =
          (remaining[a[i]] || 0) + 1;
      }
    }

    // Затем проверяем остальные буквы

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

  // СОСТОЯНИЕ КЛАВИАТУРЫ

  function updateKeyboard(letters, result) {
    letters.forEach((letter, i) => {
      const next = result[i];

      const old = keyboardStatus[letter];

      const rank = {
        absent: 1,
        present: 2,
        correct: 3
      };

      if (
        !old ||
        rank[next] > rank[old]
      ) {
        keyboardStatus[letter] = next;
      }
    });
  }

  // ПРОВЕРКА СЛОВА

  function checkGuess() {
    const length =
      [...currentPuzzle.word].length;

    if ([...input].length !== length) {
      toast(`Введите ${length} букв`);
      return;
    }

    const letters = [...input];

    const result = evaluateGuess(
      input,
      currentPuzzle.word
    );

    guesses.push({
      letters,
      result
    });

    updateKeyboard(letters, result);

    const won = result.every(
      x => x === "correct"
    );

    activeRow++;
    input = "";

    renderBoard();
    renderKeyboard();

    if (won) {
      stopTimer();

      const reward = Math.min(
        100,
        30 +
        Math.max(0, length - 3) * 10 +
        (currentMode === "hard" ? 15 : 0)
      );

      state.coins += reward;

      if (
        !state.completed[currentMode].includes(
          currentLevel
        )
      ) {
        state.completed[currentMode].push(
          currentLevel
        );
      }

      if (
        currentMode !== "daily" &&
        currentLevel >= state.progress[currentMode]
      ) {
        state.progress[currentMode] =
          currentLevel + 1;
      }

      saveState();

      showModal(
        "🎉",
        "Уровень пройден!",
        `Правильно: ${currentPuzzle.word}. Награда: +${reward} монет.`,
        [
          {
            label: "Следующий уровень",

            action: () => {
              closeModal();

              startLevel(
                currentMode === "daily"
                  ? 1
                  : currentLevel + 1
              );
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

    } else if (
      activeRow >=
      (currentMode === "hard" ? 5 : 6)
    ) {
      stopTimer();

      finishLoss("Попытки закончились.");
    }
  }

  // ПОРАЖЕНИЕ

  function finishLoss(prefix) {
    showModal(
      "😔",
      "Попробуй ещё!",
      `${prefix} Загаданное слово: ${currentPuzzle.word}.`,
      [
        {
          label: "Повторить",

          action: () => {
            closeModal();
            startLevel(currentLevel);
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

  // МОДАЛЬНЫЕ ОКНА

  function showModal(
    icon,
    title,
    message,
    actions
  ) {
    $("#modal-icon").textContent = icon;

    $("#modal-title").textContent = title;

    $("#modal-message").textContent =
      message;

    const container = $("#modal-actions");

    container.innerHTML = "";

    actions.forEach(item => {
      const button =
        document.createElement("button");

      button.textContent = item.label;

      if (item.secondary) {
        button.classList.add("secondary");
      }

      button.addEventListener(
        "click",
        item.action
      );

      container.appendChild(button);
    });

    $("#modal").classList.remove("hidden");
  }

  function closeModal() {
    $("#modal").classList.add("hidden");
  }

  // ПОКУПКА ПОДСКАЗОК

  function buyHint(type) {
    if (state.coins < HINT_COST) {
      toast("Недостаточно монет! Нужно 70 🟡");
      return;
    }

    const length =
      [...currentPuzzle.word].length;

    // ПЕРВАЯ ПОДСКАЗКА: ОТКРЫТИЕ БУКВЫ

    if (type === "letter") {
      const current = [...input];

      const candidates = [];

      for (let i = 0; i < length; i++) {
        if (
          current[i] !== currentPuzzle.word[i]
        ) {
          candidates.push(i);
        }
      }

      if (!candidates.length) {
        toast("Все буквы уже открыты");
        return;
      }

      const index =
        candidates[
          Math.floor(
            Math.random() * candidates.length
          )
        ];

      while (current.length <= index) {
        current.push("");
      }

      current[index] =
        currentPuzzle.word[index];

      input = current.join("");

      state.coins -= HINT_COST;

      hintCount++;

      saveState();

      renderBoard();

      toast("Буква открыта!");

    } else {

      // ВТОРАЯ ПОДСКАЗКА: АССОЦИАЦИИ

      if (hintCount >= 2) {
        toast("Подсказка уже использована");
        return;
      }

      state.coins -= HINT_COST;

      hintCount++;

      saveState();

      $("#hint-text").textContent =
        `Ассоциация: ${currentPuzzle.associations}`;

      $("#hint-text").parentElement.classList.remove(
        "hidden"
      );

      toast("Подсказка открыта!");
    }
  }

  // ВОЗВРАТ К УРОВНЯМ

  function backToLevels() {
    stopTimer();

    renderLevels();

    showScreen("levels");
  }

  // ОБРАБОТЧИКИ КНОПОК

  $$(".mode-card").forEach(card => {
    card.addEventListener("click", () => {
      currentMode = card.dataset.mode;

      renderLevels();

      showScreen("levels");
    });
  });

  $$(".back-button").forEach(button => {
    button.addEventListener("click", () => {
      if (button.dataset.back === "home") {
        showScreen("home");

      } else {
        backToLevels();
      }
    });
  });

  // ПЕРЕКЛЮЧЕНИЕ ТЕМЫ

  $("#theme-toggle").addEventListener(
    "click",
    () => {
      state.theme =
        state.theme === "dark"
          ? "light"
          : "dark";

      saveState();

      renderTheme();
    }
  );

  // СУНДУК

  $("#chest-button").addEventListener(
    "click",
    openChest
  );

  // ПРОВЕРКА СЛОВА

  $("#check-button").addEventListener(
    "click",
    checkGuess
  );

  // ПОДСКАЗКИ

  $("#letter-hint").addEventListener(
    "click",
    () => buyHint("letter")
  );

  $("#association-hint").addEventListener(
    "click",
    () => buyHint("association")
  );

  // СКРЫТИЕ ПОДСКАЗКИ

  $("#hint-dismiss").addEventListener(
    "click",
    () => {
      $("#hint-text").parentElement.classList.add(
        "hidden"
      );
    }
  );

  // ФИЗИЧЕСКАЯ КЛАВИАТУРА

  document.addEventListener(
    "keydown",
    event => {
      if (
        !$("#game-screen").classList.contains("active") ||
        !$("#modal").classList.contains("hidden")
      ) {
        return;
      }

      const key =
        event.key.toLocaleUpperCase("ru-RU");

      if (key === "BACKSPACE") {
        removeLetter();
        event.preventDefault();

      } else if (key === "ENTER") {
        checkGuess();

      } else if (/^[А-ЯЁ]$/.test(key)) {
        addLetter(key);
      }
    }
  );

  // СИНХРОНИЗАЦИЯ TELEGRAM CLOUD STORAGE

  if (
    tg &&
    tg.CloudStorage &&
    typeof tg.CloudStorage.getItem === "function"
  ) {
    try {
      tg.CloudStorage.getItem(
        STORAGE_KEY,
        (error, value) => {
          if (!error && value) {
            try {
              const cloud = JSON.parse(value);

              const localStamp = Number(
                localStorage.getItem(
                  STORAGE_KEY + "_updated"
                ) || 0
              );

              const cloudStamp = Number(
                cloud.updatedAt || 0
              );

              if (cloudStamp > localStamp) {
                state = {
                  ...state,
                  ...cloud,

                  progress: {
                    ...state.progress,
                    ...cloud.progress
                  },

                  completed: {
                    ...state.completed,
                    ...cloud.completed
                  }
                };

                localStorage.setItem(
                  STORAGE_KEY,
                  JSON.stringify(state)
                );

                renderTheme();
                renderChest();
                updateBalances();
              }

            } catch (_) {}
          }
        }
      );

    } catch (_) {}
  }

  // СОХРАНЕНИЕ ПРИ ЗАКРЫТИИ ПРИЛОЖЕНИЯ

  window.addEventListener(
    "pagehide",
    saveState
  );

  // ПЕРВОНАЧАЛЬНАЯ ИНИЦИАЛИЗАЦИЯ

  renderTheme();

  renderChest();

  updateBalances();

  // ОБНОВЛЕНИЕ ТАЙМЕРА СУНДУКА

  setInterval(renderChest, 1000);

})();