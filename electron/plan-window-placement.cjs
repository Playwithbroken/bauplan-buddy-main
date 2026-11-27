const fs = require("node:fs");
const path = require("node:path");
const { setTimeout, clearTimeout } = require("node:timers");

const planKinds = ["week", "project"];

function planWindowKind(route) {
  if (/^\/week-plan\/window\/\d{4}-\d{2}-\d{2}$/.test(route.split("?")[0])) return "week";
  if (route.startsWith("/project-plan/")) return "project";
  return null;
}

function validPlacement(value) {
  const bounds = value?.bounds;
  return Number.isSafeInteger(value?.displayId) && bounds
    && [bounds.x, bounds.y].every(coordinate => Number.isSafeInteger(coordinate) && Math.abs(coordinate) <= 1_000_000)
    && [bounds.width, bounds.height].every(size => Number.isSafeInteger(size) && size > 0 && size <= 65_536);
}

function fitPlanWindowBounds(bounds, area, center = false) {
  const width = Math.min(bounds.width, area.width);
  const height = Math.min(bounds.height, area.height);
  return {
    x: center ? area.x + Math.floor((area.width - width) / 2) : Math.max(area.x, Math.min(bounds.x, area.x + area.width - width)),
    y: center ? area.y + Math.floor((area.height - height) / 2) : Math.max(area.y, Math.min(bounds.y, area.y + area.height - height)),
    width,
    height,
  };
}

function restorePlanWindowBounds(saved, displays, fallbackDisplay, initialSize) {
  const previousDisplay = saved && displays.find(display => display.id === saved.displayId);
  if (!previousDisplay) return fitPlanWindowBounds(saved?.bounds ?? initialSize, fallbackDisplay.workArea, true);
  const area = previousDisplay.workArea;
  return fitPlanWindowBounds({ ...saved.bounds, x: area.x + saved.bounds.x, y: area.y + saved.bounds.y }, area);
}

function intersectsArea(bounds, area) {
  return bounds.x < area.x + area.width && bounds.x + bounds.width > area.x
    && bounds.y < area.y + area.height && bounds.y + bounds.height > area.y;
}

function sameBounds(first, second) {
  return first.x === second.x && first.y === second.y && first.width === second.width && first.height === second.height;
}

function createPlanWindowPlacementStore(filePath, onError) {
  const placements = {};
  try {
    if (fs.statSync(filePath).size <= 4096) {
      const saved = JSON.parse(fs.readFileSync(filePath, "utf8"));
      if (saved?.version === 1) {
        for (const kind of planKinds) {
          const value = saved.placements?.[kind];
          if (validPlacement(value)) {
            const { x, y, width, height } = value.bounds;
            placements[kind] = { displayId: value.displayId, bounds: { x, y, width, height } };
          }
        }
      }
    }
  } catch {
    // An absent or unreadable preference starts with the default position.
  }

  let timer;
  let dirty = false;
  const temporaryPath = filePath + ".tmp";

  function flush() {
    clearTimeout(timer);
    if (!dirty) return;
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(temporaryPath, JSON.stringify({ version: 1, placements }), "utf8");
      fs.renameSync(temporaryPath, filePath);
      dirty = false;
    } catch (error) {
      onError?.(error);
    }
  }

  return {
    get: kind => placements[kind],
    remember(kind, display, bounds) {
      const relative = { ...bounds, x: bounds.x - display.workArea.x, y: bounds.y - display.workArea.y };
      const value = { displayId: display.id, bounds: relative };
      if (!validPlacement(value)) return;
      const current = placements[kind];
      if (current?.displayId === value.displayId && sameBounds(current.bounds, value.bounds)) return;
      placements[kind] = value;
      dirty = true;
      clearTimeout(timer);
      timer = setTimeout(flush, 400);
      timer.unref();
    },
    flush,
  };
}

module.exports = { createPlanWindowPlacementStore, fitPlanWindowBounds, intersectsArea, planWindowKind, restorePlanWindowBounds, sameBounds };
