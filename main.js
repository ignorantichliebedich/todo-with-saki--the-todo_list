const { app, BrowserWindow, ipcMain, Menu, dialog, screen } = require('electron');
const path = require('path');
const fs = require('node:fs');

let mainWindow;
let desktopPetWindow;
let forceQuit = false;
let closePromptOpen = false;
const AI_SYSTEM_PROMPT_FILES = ['ai_system_prompt.txt', 'ai_system_prompt.md'];
const DEFAULT_AI_SYSTEM_PROMPT = 'You are Saki, a concise and practical productivity assistant. Give actionable steps and short follow-up questions when useful.';

const CLOSE_I18N = {
  en: {
    title: 'Close todo_with_saki?',
    message: 'Send Saki to the background as a desktop pet, or exit completely?',
    background: 'Background',
    exit: 'Exit',
    cancel: 'Cancel'
  },
  zh: {
    title: '关闭 todo_with_saki？',
    message: '让 Saki 到后台变成桌面宠物，还是完全退出？',
    background: '到后台',
    exit: '退出',
    cancel: '取消'
  },
  ja: {
    title: 'todo_with_saki を閉じますか？',
    message: 'Saki をデスクトップペットとして背景に置くか、完全に終了しますか？',
    background: '背景へ',
    exit: '終了',
    cancel: 'キャンセル'
  },
  ko: {
    title: 'todo_with_saki를 닫을까요?',
    message: 'Saki를 데스크톱 펫으로 백그라운드에 둘까요, 아니면 완전히 종료할까요?',
    background: '백그라운드',
    exit: '종료',
    cancel: '취소'
  },
  de: {
    title: 'todo_with_saki schließen?',
    message: 'Saki als Desktop-Pet im Hintergrund behalten oder die App vollständig beenden?',
    background: 'Hintergrund',
    exit: 'Beenden',
    cancel: 'Abbrechen'
  },
  ru: {
    title: 'Закрыть todo_with_saki?',
    message: 'Оставить Saki в фоне как desktop-питомца или полностью выйти?',
    background: 'В фон',
    exit: 'Выйти',
    cancel: 'Отмена'
  },
  fr: {
    title: 'Fermer todo_with_saki ?',
    message: 'Garder Saki en arrière-plan comme compagnon de bureau, ou quitter complètement ?',
    background: 'Arrière-plan',
    exit: 'Quitter',
    cancel: 'Annuler'
  }
};

function normalizeAiUrl(rawUrl) {
  const fallback = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';
  const text = String(rawUrl || '').trim();
  if (!text) return fallback;
  const trimmed = text.replace(/\/+$/, '');
  if (/\/compatible-mode\/v1$/i.test(trimmed) || /\/v1$/i.test(trimmed)) {
    return `${trimmed}/chat/completions`;
  }
  return trimmed;
}

function readAiSystemPrompt() {
  try {
    for (const filename of AI_SYSTEM_PROMPT_FILES) {
      const fullPath = path.join(__dirname, filename);
      if (!fs.existsSync(fullPath)) continue;
      const text = fs.readFileSync(fullPath, 'utf8').trim();
      return {
        prompt: text || DEFAULT_AI_SYSTEM_PROMPT,
        filePath: fullPath,
        loaded: true
      };
    }
    return {
      prompt: DEFAULT_AI_SYSTEM_PROMPT,
      filePath: path.join(__dirname, AI_SYSTEM_PROMPT_FILES[0]),
      loaded: false
    };
  } catch (error) {
    return {
      prompt: DEFAULT_AI_SYSTEM_PROMPT,
      filePath: path.join(__dirname, AI_SYSTEM_PROMPT_FILES[0]),
      loaded: false,
      error: String(error && error.message ? error.message : error)
    };
  }
}

function normalizeLang(rawLang) {
  const lang = String(rawLang || '').toLowerCase();
  if (CLOSE_I18N[lang]) return lang;
  if (lang.startsWith('zh')) return 'zh';
  if (lang.startsWith('ja')) return 'ja';
  if (lang.startsWith('ko')) return 'ko';
  if (lang.startsWith('de')) return 'de';
  if (lang.startsWith('ru')) return 'ru';
  if (lang.startsWith('fr')) return 'fr';
  return 'en';
}

async function currentRendererLang() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    try {
      const lang = await mainWindow.webContents.executeJavaScript(
        `(() => {
          try {
            return localStorage.getItem('todo_with_saki.lang')
              || localStorage.getItem('claude.todo.lang')
              || localStorage.getItem('Codex.todo.lang')
              || '';
          } catch (error) {
            return '';
          }
        })()`,
        true
      );
      return normalizeLang(lang);
    } catch (error) {
      // Fall back to the OS locale below.
    }
  }
  return normalizeLang(app.getLocale());
}

function desktopPetBounds() {
  const display = screen.getPrimaryDisplay();
  const { x, y, width, height } = display.workArea;
  const petWidth = 190;
  const petHeight = 188;
  return {
    width: petWidth,
    height: petHeight,
    x: x + width - petWidth - 22,
    y: y + height - petHeight - 22
  };
}

function createDesktopPetWindow() {
  if (desktopPetWindow && !desktopPetWindow.isDestroyed()) return desktopPetWindow;
  const bounds = desktopPetBounds();
  desktopPetWindow = new BrowserWindow({
    width: bounds.width,
    height: bounds.height,
    x: bounds.x,
    y: bounds.y,
    minWidth: bounds.width,
    minHeight: bounds.height,
    maxWidth: bounds.width,
    maxHeight: bounds.height,
    frame: false,
    transparent: true,
    resizable: false,
    movable: true,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    backgroundColor: '#00000000',
    icon: path.join(__dirname, 'icon', 'saki.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  desktopPetWindow.setAlwaysOnTop(true, 'floating');
  desktopPetWindow.loadFile('index.html', {
    query: { desktopPet: '1' }
  });
  desktopPetWindow.on('closed', () => {
    desktopPetWindow = null;
  });
  return desktopPetWindow;
}

function showDesktopPet() {
  const pet = createDesktopPetWindow();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setSkipTaskbar(true);
    mainWindow.hide();
  }
  if (!pet.webContents.isLoading()) {
    pet.webContents.send('desktop-pet-refresh');
  }
  pet.showInactive();
}

function restoreMainWindow() {
  if (desktopPetWindow && !desktopPetWindow.isDestroyed()) {
    desktopPetWindow.hide();
  }
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow();
    return;
  }
  mainWindow.setSkipTaskbar(false);
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

async function promptCloseChoice() {
  if (!mainWindow || mainWindow.isDestroyed() || closePromptOpen) return;
  closePromptOpen = true;
  try {
    const lang = await currentRendererLang();
    const t = CLOSE_I18N[lang] || CLOSE_I18N.en;
    const result = await dialog.showMessageBox(mainWindow, {
      type: 'question',
      title: t.title,
      message: t.message,
      buttons: [t.background, t.exit, t.cancel],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
      normalizeAccessKeys: true
    });

    if (result.response === 0) {
      showDesktopPet();
    } else if (result.response === 1) {
      forceQuit = true;
      if (desktopPetWindow && !desktopPetWindow.isDestroyed()) {
        desktopPetWindow.destroy();
      }
      app.quit();
    }
  } finally {
    closePromptOpen = false;
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 440,
    height: 680,
    minWidth: 320,
    minHeight: 420,
    frame: false,
    thickFrame: true,
    icon: path.join(__dirname, 'icon', 'saki.ico'),
    backgroundColor: '#f5f1ea',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  Menu.setApplicationMenu(null);
  mainWindow.loadFile('index.html');

  mainWindow.on('minimize', (event) => {
    if (forceQuit) return;
    event.preventDefault();
    showDesktopPet();
  });
  mainWindow.on('close', (event) => {
    if (forceQuit) return;
    event.preventDefault();
    promptCloseChoice();
  });
  mainWindow.on('maximize', () => {
    mainWindow.webContents.send('maximize-change', true);
  });
  mainWindow.on('unmaximize', () => {
    mainWindow.webContents.send('maximize-change', false);
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(createWindow);

ipcMain.handle('toggle-always-on-top', () => {
  if (!mainWindow) return false;
  const next = !mainWindow.isAlwaysOnTop();
  mainWindow.setAlwaysOnTop(next, 'screen-saver');
  return next;
});

ipcMain.handle('is-always-on-top', () => {
  return mainWindow ? mainWindow.isAlwaysOnTop() : false;
});

ipcMain.handle('window-minimize', () => {
  if (mainWindow) showDesktopPet();
});

ipcMain.handle('window-maximize', () => {
  if (!mainWindow) return false;
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
    return false;
  }
  mainWindow.maximize();
  return true;
});

ipcMain.handle('window-close', () => {
  if (mainWindow) mainWindow.close();
});

ipcMain.handle('hide-to-desktop-pet', () => {
  showDesktopPet();
});

ipcMain.handle('restore-from-desktop-pet', () => {
  restoreMainWindow();
});

ipcMain.handle('startup-get', () => {
  try {
    const info = app.getLoginItemSettings();
    return {
      supported: true,
      enabled: !!info.openAtLogin
    };
  } catch (error) {
    return {
      supported: false,
      enabled: false,
      error: String(error && error.message ? error.message : error)
    };
  }
});

ipcMain.handle('startup-set', (_, enabled) => {
  try {
    app.setLoginItemSettings({
      openAtLogin: !!enabled
    });
    const info = app.getLoginItemSettings();
    return {
      supported: true,
      enabled: !!info.openAtLogin
    };
  } catch (error) {
    return {
      supported: false,
      enabled: false,
      error: String(error && error.message ? error.message : error)
    };
  }
});

ipcMain.handle('ai-request', async (_, payload) => {
  try {
    const url = normalizeAiUrl(payload && payload.url);
    const headers = (payload && payload.headers && typeof payload.headers === 'object')
      ? payload.headers
      : {};
    const body = payload && payload.body ? payload.body : {};

    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body)
    });
    const text = await response.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch (error) {
      data = null;
    }

    return {
      ok: response.ok,
      status: response.status,
      statusText: response.statusText,
      url,
      data,
      text
    };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      statusText: 'FETCH_ERROR',
      error: String(error && error.message ? error.message : error)
    };
  }
});

ipcMain.handle('ai-get-system-prompt', () => {
  return readAiSystemPrompt();
});

app.on('before-quit', () => {
  forceQuit = true;
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    restoreMainWindow();
    return;
  }
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
