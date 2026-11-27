import { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export interface PasswordVisibilityToggleProps {
  shown: boolean;
  onShownChange: (shown: boolean) => void;
  disabled?: boolean;
  autoHideSeconds?: number;
}

export const PasswordVisibilityToggle = ({
  shown,
  onShownChange,
  disabled = false,
  autoHideSeconds = 5,
}: PasswordVisibilityToggleProps) => {
  const [remainingSeconds, setRemainingSeconds] = useState(autoHideSeconds);

  useEffect(() => {
    if (!shown) {
      setRemainingSeconds(autoHideSeconds);
      return;
    }

    if (disabled) {
      onShownChange(false);
      return;
    }

    setRemainingSeconds(autoHideSeconds);
    const intervalId = window.setInterval(() => {
      setRemainingSeconds((prev) => (prev > 1 ? prev - 1 : 1));
    }, 1000);
    const timeoutId = window.setTimeout(() => {
      onShownChange(false);
    }, autoHideSeconds * 1000);

    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(timeoutId);
    };
  }, [shown, disabled, autoHideSeconds, onShownChange]);

  return (
    <button
      type="button"
      aria-label={shown ? 'Passwort verbergen' : 'Passwort anzeigen'}
      title={
        shown
          ? `Passwort wird in ${remainingSeconds}s automatisch verborgen`
          : `Passwort kurz anzeigen (${autoHideSeconds}s)`
      }
      onClick={() => onShownChange(!shown)}
      disabled={disabled}
      style={{
        minHeight: '26px',
        minWidth: '26px',
        height: '26px',
        padding: shown ? '0 7px' : '0 5px',
      }}
      className={
        shown
          ? 'absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center justify-center gap-1 rounded-md border-0 bg-teal-50 text-teal-800 ring-1 ring-teal-200 transition-colors hover:bg-teal-100 disabled:pointer-events-none disabled:opacity-50 dark:bg-teal-950/60 dark:text-teal-200 dark:ring-teal-800 dark:hover:bg-teal-900/70'
          : 'absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center justify-center rounded-md border-0 bg-transparent text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground disabled:pointer-events-none disabled:opacity-50'
      }
    >
      {shown ? (
        <>
          <EyeOff className="h-3.5 w-3.5 shrink-0" />
          <span className="text-[11px] font-medium leading-none tabular-nums">
            {remainingSeconds}s
          </span>
        </>
      ) : (
        <Eye className="h-3.5 w-3.5 shrink-0" />
      )}
    </button>
  );
};
