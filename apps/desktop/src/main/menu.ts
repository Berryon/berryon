import { app, type BaseWindow, Menu, type MenuItemConstructorOptions } from "electron";

export interface DesktopMenuActions {
  openExamples: () => void;
  navigateBack: () => void;
  navigateForward: () => void;
  navigateHome: () => void;
  reload: (focused: BaseWindow | undefined, ignoreCache: boolean) => void;
  openDataDir: () => void;
  openLogsDir: () => void;
  checkForUpdates: () => void;
  openDocs: () => void;
}

export function installDesktopMenu(actions: DesktopMenuActions): void {
  const isMac = process.platform === "darwin";

  const template: MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: "about" as const },
              { type: "separator" as const },
              { label: "Check for Updates…", click: actions.checkForUpdates },
              { type: "separator" as const },
              { role: "services" as const },
              { type: "separator" as const },
              { role: "hide" as const },
              { role: "hideOthers" as const },
              { role: "unhide" as const },
              { type: "separator" as const },
              { role: "quit" as const },
            ],
          },
        ]
      : []),
    {
      label: "File",
      submenu: [
        { label: "Open Example Projects", click: actions.openExamples },
        { type: "separator" },
        { label: "Open Workspace Data Folder", click: actions.openDataDir },
        { label: "Open Logs Folder", click: actions.openLogsDir },
        { type: "separator" },
        isMac ? { role: "close" } : { role: "quit" },
      ],
    },
    { role: "editMenu" },
    {
      label: "View",
      submenu: [
        { label: "Back", accelerator: "CmdOrCtrl+[", click: actions.navigateBack },
        { label: "Forward", accelerator: "CmdOrCtrl+]", click: actions.navigateForward },
        {
          label: "Workspace Home",
          accelerator: "CmdOrCtrl+Shift+H",
          click: actions.navigateHome,
        },
        { type: "separator" },
        {
          label: "Reload",
          accelerator: "CmdOrCtrl+R",
          click: (_item, focused) => actions.reload(focused, false),
        },
        {
          label: "Force Reload",
          accelerator: "CmdOrCtrl+Shift+R",
          click: (_item, focused) => actions.reload(focused, true),
        },
        { role: "toggleDevTools" },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
    { role: "windowMenu" },
    {
      role: "help",
      submenu: [
        { label: "Berryon Documentation", click: actions.openDocs },
        ...(!isMac ? [{ label: "Check for Updates…", click: actions.checkForUpdates }] : []),
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}
