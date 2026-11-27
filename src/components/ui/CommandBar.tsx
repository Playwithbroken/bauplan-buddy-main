import React, { useEffect, useState } from "react";
import { Command } from "cmdk";
import {
  ArrowRight,
  Calendar,
  FileText,
  Plus,
  Search,
  Settings,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Dialog } from "@/components/ui/DraggableDialog";
import { DialogFrame } from "@/components/ui/dialog-frame";

export const CommandBar = () => {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.key === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((currentOpen) => !currentOpen);
      }
    };

    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, []);

  const runCommand = (command: () => void) => {
    setOpen(false);
    command();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogFrame
        title="Befehlspalette"
        width="max-w-2xl"
        minWidth={760}
        minHeight={420}
        bodyClassName="overflow-hidden p-0"
        windowClassName="bg-transparent border-none shadow-2xl"
        onClose={() => setOpen(false)}
        showMinimizeToggle={false}
        showFullscreenToggle={false}
      >
        <div className="glass-card overflow-hidden rounded-xl border border-white/10">
          <Command className="bg-transparent">
            <div
              className="flex items-center border-b border-white/10 px-4"
              cmdk-input-wrapper=""
            >
              <Search className="mr-2 h-5 w-5 shrink-0 text-white opacity-50" />
              <Command.Input
                placeholder="Befehl oder Seite suchen..."
                className="flex h-14 w-full rounded-md bg-transparent py-3 text-lg text-white outline-none placeholder:text-white/40 disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>
            <Command.List className="max-h-[300px] overflow-y-auto overflow-x-hidden px-2 py-2">
              <Command.Empty className="py-6 text-center text-sm text-white/50">
                Keine Treffer gefunden.
              </Command.Empty>

              <Command.Group
                heading="Vorschlaege"
                className="px-2 py-1.5 text-xs font-medium text-white/70"
              >
                <Command.Item
                  onSelect={() => runCommand(() => navigate("/quotes"))}
                  className="relative flex cursor-default select-none items-center rounded-sm px-2 py-2 text-sm outline-none aria-selected:bg-white/10 aria-selected:text-white data-[disabled]:pointer-events-none data-[disabled]:opacity-50"
                >
                  <FileText className="mr-2 h-4 w-4" />
                  <span>Neues Angebot erstellen</span>
                  <span className="ml-auto text-xs tracking-widest text-white/40">
                    Strg+N
                  </span>
                </Command.Item>
                <Command.Item
                  onSelect={() => runCommand(() => navigate("/projects"))}
                  className="relative flex cursor-default select-none items-center rounded-sm px-2 py-2 text-sm outline-none aria-selected:bg-white/10 aria-selected:text-white data-[disabled]:pointer-events-none data-[disabled]:opacity-50"
                >
                  <Plus className="mr-2 h-4 w-4" />
                  <span>Neues Projekt</span>
                </Command.Item>
              </Command.Group>

              <Command.Group
                heading="Navigation"
                className="mt-2 px-2 py-1.5 text-xs font-medium text-white/70"
              >
                <Command.Item
                  onSelect={() => runCommand(() => navigate("/dashboard"))}
                  className="relative flex cursor-default select-none items-center rounded-sm px-2 py-2 text-sm outline-none aria-selected:bg-white/10 aria-selected:text-white data-[disabled]:pointer-events-none data-[disabled]:opacity-50"
                >
                  <ArrowRight className="mr-2 h-4 w-4" />
                  <span>Zum Dashboard</span>
                </Command.Item>
                <Command.Item
                  onSelect={() => runCommand(() => navigate("/calendar"))}
                  className="relative flex cursor-default select-none items-center rounded-sm px-2 py-2 text-sm outline-none aria-selected:bg-white/10 aria-selected:text-white data-[disabled]:pointer-events-none data-[disabled]:opacity-50"
                >
                  <Calendar className="mr-2 h-4 w-4" />
                  <span>Kalender</span>
                </Command.Item>
                <Command.Item
                  onSelect={() => runCommand(() => navigate("/settings"))}
                  className="relative flex cursor-default select-none items-center rounded-sm px-2 py-2 text-sm outline-none aria-selected:bg-white/10 aria-selected:text-white data-[disabled]:pointer-events-none data-[disabled]:opacity-50"
                >
                  <Settings className="mr-2 h-4 w-4" />
                  <span>Einstellungen</span>
                </Command.Item>
              </Command.Group>
            </Command.List>

            <div className="flex items-center justify-between border-t border-white/10 px-4 py-2 text-xs text-white/40">
              <div className="flex gap-2">
                <span>Auswaehlen</span>
                <kbd className="pointer-events-none inline-flex h-5 select-none items-center gap-1 rounded border border-white/10 bg-white/5 px-1.5 font-mono text-[10px] font-medium opacity-100">
                  Enter
                </kbd>
              </div>
              <div className="flex gap-2">
                <span>Navigieren</span>
                <kbd className="pointer-events-none inline-flex h-5 select-none items-center gap-1 rounded border border-white/10 bg-white/5 px-1.5 font-mono text-[10px] font-medium opacity-100">
                  Hoch/Runter
                </kbd>
              </div>
            </div>
          </Command>
        </div>
      </DialogFrame>
    </Dialog>
  );
};
