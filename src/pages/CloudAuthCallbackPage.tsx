import React from 'react';
import { useCloudAuthCallbackState } from '@/components/cloud/useCloudAuthCallbackState';
import { Loader2, CheckCircle2, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';

const CloudAuthCallbackPage: React.FC = () => {
  const { navigate, status, errorMessage } = useCloudAuthCallbackState();

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-background p-4">
      <div className="max-w-md w-full p-8 bg-card rounded-xl shadow-lg border border-border text-center">
        {status === 'loading' && (
          <>
            <Loader2 className="w-16 h-16 text-primary animate-spin mx-auto mb-6" />
            <h2 className="text-2xl font-semibold mb-2">Verbindung wird hergestellt...</h2>
            <p className="text-muted-foreground">Bitte warten Sie, während wir Ihre Cloud-Verbindung sichern.</p>
          </>
        )}
        
        {status === 'success' && (
          <>
            <CheckCircle2 className="w-16 h-16 text-green-500 mx-auto mb-6" />
            <h2 className="text-2xl font-semibold mb-2">Erfolgreich Verbunden</h2>
            <p className="text-muted-foreground mb-6">Ihre Cloud-Speicher-Anbindung wurde erfolgreich eingerichtet.</p>
            <Button onClick={() => navigate('/settings/storage')} className="w-full">
              Zurück zu den Einstellungen
            </Button>
          </>
        )}

        {status === 'error' && (
          <>
            <XCircle className="w-16 h-16 text-destructive mx-auto mb-6" />
            <h2 className="text-2xl font-semibold mb-2">Verbindung Fehlgeschlagen</h2>
            <p className="text-destructive mb-6">{errorMessage}</p>
            <Button onClick={() => navigate('/settings/storage')} variant="outline" className="w-full">
              Diesen Vorgang Abbrechen
            </Button>
          </>
        )}
      </div>
    </div>
  );
};

export default CloudAuthCallbackPage;
