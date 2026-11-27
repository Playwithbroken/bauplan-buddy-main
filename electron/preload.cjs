const { contextBridge, ipcRenderer } = require('electron');

const invoke = (channel, payload) => ipcRenderer.invoke(channel, payload);

const desktopApi = {
  isDesktop: true,
  ping: () => invoke("desktop:ping"),
  openTearOff: (path, title, width, height) =>
    invoke("desktop:open-tear-off", { path, title, width, height }),
  notify: (title, body) => invoke("desktop:notify", { title, body }),
  openExternal: (url) => invoke("desktop:open-external", url),
  openPath: (targetPath) => invoke("desktop:file:open-path", targetPath),
  openFileDialog: (filters, properties, title) =>
    invoke("desktop:file:open-dialog", { filters, properties, title }),
  readFile: (targetPath) => invoke("desktop:file:read", targetPath),
  writeFile: (filename, dataBase64, directory) =>
    invoke("desktop:file:write", { filename, dataBase64, directory }),
  chooseCalculationArchive: () => invoke("desktop:calculation-archive:choose"),
  writeCalculationArchive: (payload) => invoke("desktop:calculation-archive:write", payload),
  projectArchiveFiles: (payload) => invoke("desktop:calculation-archive:project-files", payload),
  deleteImportedFile: (targetPath) =>
    invoke("desktop:file:delete-imported", targetPath),
  deleteEInvoiceArtifact: (targetPath) =>
    invoke("desktop:file:delete-einvoice-artifact", targetPath),
  revokeFileAccess: (targetPath) =>
    invoke("desktop:file:revoke-access", targetPath),
  fileExists: (targetPath) => invoke("desktop:file:exists", targetPath),
  checkForUpdates: () => invoke("desktop:updater:check"),
  downloadUpdate: () => invoke("desktop:updater:download"),
  installUpdate: () => invoke("desktop:updater:install"),
  getDiagnostics: () => invoke("desktop:diagnostics:get"),
  inspectAuditAnchor: (snapshot) =>
    invoke("desktop:audit-anchor:inspect", snapshot),
  initializeAuditAnchor: (snapshot) =>
    invoke("desktop:audit-anchor:initialize", snapshot),
  advanceAuditAnchor: (previous, next) =>
    invoke("desktop:audit-anchor:advance", { previous, next }),
  replaceAuditAnchorForRestore: (previous, next) =>
    invoke("desktop:audit-anchor:replace-for-restore", { previous, next }),
  recoverAuditAnchorForRestore: (current, next) =>
    invoke("desktop:audit-anchor:recover-for-restore", { current, next }),
  getEInvoiceValidatorStatus: () => invoke("desktop:einvoice-validator:status"),
  validateEInvoiceXml: (targetPath) =>
    invoke("desktop:einvoice-validator:validate", targetPath),
  validateGeneratedEInvoiceXml: (invoiceId, xml) =>
    invoke("desktop:einvoice-validator:validate-generated", { invoiceId, xml }),
  onUpdaterEvent: (handler) => {
    const listener = (_event, payload) => handler(payload);
    ipcRenderer.on("desktop:updater:event", listener);
    return () => ipcRenderer.removeListener("desktop:updater:event", listener);
  },
};

contextBridge.exposeInMainWorld("desktop", desktopApi);
