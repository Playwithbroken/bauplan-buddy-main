const getCachedEmergencyCounts = () => {
  try {
    const appState = localStorage.getItem("app-storage");
    if (!appState) {
      return { projects: 0, invoices: 0, customers: 0, tasks: 0 };
    }

    const parsed = JSON.parse(appState);
    return {
      projects: parsed.projects?.length || 0,
      invoices: parsed.invoices?.length || 0,
      customers: parsed.customers?.length || 0,
      tasks: parsed.tasks?.length || 0,
    };
  } catch (error) {
    console.warn("Could not load cached data:", error);
    return { projects: 0, invoices: 0, customers: 0, tasks: 0 };
  }
};

const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (char) => {
    switch (char) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      case "'":
        return "&#39;";
      default:
        return char;
    }
  });

const bindEmergencyActions = (rootElement: HTMLElement): void => {
  rootElement
    .querySelector<HTMLButtonElement>('[data-emergency-action="reload"]')
    ?.addEventListener("click", () => window.location.reload());
  rootElement
    .querySelector<HTMLButtonElement>('[data-emergency-action="clear"]')
    ?.addEventListener("click", () => {
      localStorage.clear();
      window.location.reload();
    });
  rootElement
    .querySelector<HTMLButtonElement>('[data-emergency-action="new-window"]')
    ?.addEventListener("click", () => {
      window.open(`${window.location.origin}/`, "_blank");
    });
};

export const renderEmergencyDashboard = (rootElement: HTMLElement): void => {
  const counts = getCachedEmergencyCounts();
  const timestamp = new Date().toLocaleString("de-DE");
  const mode = navigator.onLine ? "NOTFALLMODUS" : "OFFLINE-MODUS";

  rootElement.innerHTML = `
    <div style="min-height:100vh;padding:32px;background:linear-gradient(135deg,#f8fafc,#e2e8f0);font-family:system-ui,-apple-system,sans-serif;color:#0f172a;">
      <div style="max-width:960px;margin:0 auto;">
        <div style="display:flex;justify-content:space-between;gap:16px;align-items:center;flex-wrap:wrap;margin-bottom:24px;">
          <div>
            <div style="font-size:28px;font-weight:800;">Bauplan Buddy</div>
            <div style="color:#475569;">React konnte nicht rechtzeitig gestartet werden. ${timestamp}</div>
          </div>
          <div style="padding:8px 12px;border-radius:999px;background:#fef3c7;border:1px solid #f59e0b;font-weight:700;color:#92400e;">
            ${mode}
          </div>
        </div>

        <div style="background:white;border:1px solid #cbd5e1;border-radius:16px;padding:24px;box-shadow:0 10px 30px rgba(15,23,42,0.08);margin-bottom:20px;">
          <div style="font-size:20px;font-weight:700;margin-bottom:8px;">App-Start fehlgeschlagen</div>
          <div style="line-height:1.6;color:#334155;margin-bottom:16px;">
            Die Hauptoberfl&auml;che hat beim Start nicht geantwortet. Diese Fallback-Ansicht zeigt nur lokale Daten und einfache Wiederherstellungsaktionen.
          </div>
          <div style="display:flex;gap:12px;flex-wrap:wrap;">
            <button type="button" data-emergency-action="reload" style="padding:10px 16px;border:none;border-radius:10px;background:#dc2626;color:white;font-weight:700;cursor:pointer;">Seite neu laden</button>
            <button type="button" data-emergency-action="clear" style="padding:10px 16px;border:none;border-radius:10px;background:#0f172a;color:white;font-weight:700;cursor:pointer;">Cache leeren</button>
            <button type="button" data-emergency-action="new-window" style="padding:10px 16px;border:1px solid #94a3b8;border-radius:10px;background:white;color:#0f172a;font-weight:700;cursor:pointer;">Neues Fenster</button>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:16px;">
          <div style="background:#dbeafe;border:1px solid #93c5fd;border-radius:14px;padding:18px;">
            <div style="font-size:12px;color:#1d4ed8;font-weight:700;text-transform:uppercase;">Projekte</div>
            <div style="font-size:32px;font-weight:800;color:#1e3a8a;">${counts.projects}</div>
          </div>
          <div style="background:#dcfce7;border:1px solid #86efac;border-radius:14px;padding:18px;">
            <div style="font-size:12px;color:#15803d;font-weight:700;text-transform:uppercase;">Rechnungen</div>
            <div style="font-size:32px;font-weight:800;color:#166534;">${counts.invoices}</div>
          </div>
          <div style="background:#fae8ff;border:1px solid #e879f9;border-radius:14px;padding:18px;">
            <div style="font-size:12px;color:#a21caf;font-weight:700;text-transform:uppercase;">Kunden</div>
            <div style="font-size:32px;font-weight:800;color:#86198f;">${counts.customers}</div>
          </div>
          <div style="background:#fef3c7;border:1px solid #fcd34d;border-radius:14px;padding:18px;">
            <div style="font-size:12px;color:#b45309;font-weight:700;text-transform:uppercase;">Aufgaben</div>
            <div style="font-size:32px;font-weight:800;color:#92400e;">${counts.tasks}</div>
          </div>
        </div>
      </div>
    </div>
  `;
  bindEmergencyActions(rootElement);
};

export const renderBootstrapError = (
  rootElement: HTMLElement,
  error: unknown,
): void => {
  const errorMessage = escapeHtml(
    error instanceof Error ? error.message : "Unbekannter Fehler",
  );

  rootElement.innerHTML = `
    <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#fee2e2;padding:24px;font-family:system-ui,-apple-system,sans-serif;">
      <div style="max-width:640px;background:white;border-radius:16px;padding:24px;border:1px solid #fecaca;box-shadow:0 10px 30px rgba(127,29,29,0.1);">
        <div style="font-size:24px;font-weight:800;color:#991b1b;margin-bottom:8px;">Bauplan Buddy konnte nicht geladen werden</div>
        <div style="color:#7f1d1d;line-height:1.6;margin-bottom:16px;">
          Fehler: ${errorMessage}
        </div>
        <button type="button" data-emergency-action="reload" style="padding:10px 16px;border:none;border-radius:10px;background:#dc2626;color:white;font-weight:700;cursor:pointer;">Seite neu laden</button>
      </div>
    </div>
  `;
  bindEmergencyActions(rootElement);
};
