const { app, BrowserWindow, Menu, dialog } = require("electron");
const { startServer } = require("./server");

let mainWindow = null;
let localServer = null;

function createAppMenu() {
  const template = [
    {
      label: "文件",
      submenu: [
        {
          label: "刷新",
          accelerator: "Ctrl+R",
          click: () => {
            if (mainWindow) {
              mainWindow.reload();
            }
          }
        },
        { type: "separator" },
        {
          label: "退出",
          accelerator: "Alt+F4",
          click: () => app.quit()
        }
      ]
    },
    {
      label: "编辑",
      submenu: [
        { label: "撤销", accelerator: "Ctrl+Z", role: "undo" },
        { label: "重做", accelerator: "Ctrl+Y", role: "redo" },
        { type: "separator" },
        { label: "剪切", accelerator: "Ctrl+X", role: "cut" },
        { label: "复制", accelerator: "Ctrl+C", role: "copy" },
        { label: "粘贴", accelerator: "Ctrl+V", role: "paste" },
        { label: "全选", accelerator: "Ctrl+A", role: "selectAll" }
      ]
    },
    {
      label: "视图",
      submenu: [
        {
          label: "放大",
          accelerator: "Ctrl+=",
          click: () => {
            if (mainWindow) {
              const contents = mainWindow.webContents;
              contents.setZoomLevel(contents.getZoomLevel() + 0.5);
            }
          }
        },
        {
          label: "缩小",
          accelerator: "Ctrl+-",
          click: () => {
            if (mainWindow) {
              const contents = mainWindow.webContents;
              contents.setZoomLevel(contents.getZoomLevel() - 0.5);
            }
          }
        },
        {
          label: "恢复默认缩放",
          accelerator: "Ctrl+0",
          click: () => {
            if (mainWindow) {
              mainWindow.webContents.setZoomLevel(0);
            }
          }
        },
        { type: "separator" },
        {
          label: "切换全屏",
          accelerator: "F11",
          click: () => {
            if (mainWindow) {
              mainWindow.setFullScreen(!mainWindow.isFullScreen());
            }
          }
        }
      ]
    },
    {
      label: "窗口",
      submenu: [
        {
          label: "最小化",
          accelerator: "Ctrl+M",
          click: () => {
            if (mainWindow) {
              mainWindow.minimize();
            }
          }
        },
        {
          label: "关闭窗口",
          accelerator: "Ctrl+W",
          click: () => {
            if (mainWindow) {
              mainWindow.close();
            }
          }
        }
      ]
    },
    {
      label: "帮助",
      submenu: [
        {
          label: "关于",
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: "info",
              title: "关于",
              message: "简历优化工具",
              detail: "本地运行，API Key 只在当前会话中使用。"
            });
          }
        }
      ]
    }
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow(port) {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 980,
    minHeight: 680,
    title: "Resume API MVP",
    backgroundColor: "#f6f7f4",
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true
    }
  });

  mainWindow.loadURL(`http://127.0.0.1:${port}`);
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

function startApp() {
  createAppMenu();
  localServer = startServer(0, (_server, port) => {
    createWindow(port);
  });

  localServer.on("error", (error) => {
    dialog.showErrorBox("启动失败", `本地服务启动失败：${error.message}`);
    app.quit();
  });
}

app.whenReady().then(startApp);

app.on("window-all-closed", () => {
  app.quit();
});

app.on("before-quit", () => {
  if (localServer) {
    localServer.close();
    localServer = null;
  }
});
