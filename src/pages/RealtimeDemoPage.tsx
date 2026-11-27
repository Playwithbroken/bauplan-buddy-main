import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  LiveActivityFeed,
  TeamPresence,
  LiveNotifications,
} from "@/components/realtime";
import { FloatingChatButton } from "@/components/realtime/FloatingChatButton";
import { useRealtimeDemoPageState } from "@/components/realtime/useRealtimeDemoPageState";
import { LayoutWithSidebar } from "@/components/LayoutWithSidebar";
import {
  Activity,
  Bell,
  MessageCircle,
  MessageSquare,
  Radio,
  Users,
  Wifi,
  WifiOff,
  Zap,
} from "lucide-react";

export function RealtimeDemoPage() {
  const {
    testEventSent,
    isConnected,
    sendTestNotification,
    sendProjectUpdate,
    sendInvoiceUpdate,
    broadcastOnlineStatus,
  } = useRealtimeDemoPageState();

  return (
    <LayoutWithSidebar
      breadcrumbItems={[
        { label: "Home", href: "/dashboard" },
        { label: "Realtime Demo" },
      ]}
    >
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-3xl space-y-2">
            <div className="flex items-center gap-3">
              <Zap className="h-8 w-8 text-blue-600" />
              <h1 className="text-3xl font-semibold tracking-tight">
                Real-Time Features Demo
              </h1>
            </div>
            <p className="text-muted-foreground">
              Live-Updates, Team-Präsenz und Echtzeit-Benachrichtigungen in
              einer konsistenten Produktansicht testen.
            </p>
          </div>
          <Badge variant={isConnected() ? "outline" : "destructive"}>
            {isConnected() ? "Realtime aktiv" : "Realtime offline"}
          </Badge>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Radio className="h-5 w-5" />
              WebSocket Status
            </CardTitle>
            <CardDescription>
              Verbindungsstatus zum Real-Time Server
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              {isConnected() ? (
                <>
                  <Wifi className="h-6 w-6 text-green-600" />
                  <div>
                    <p className="font-medium text-green-600">Verbunden</p>
                    <p className="text-sm text-muted-foreground">
                      Echtzeit-Updates aktiv
                    </p>
                  </div>
                  <Badge variant="outline" className="sm:ml-auto">
                    Online
                  </Badge>
                </>
              ) : (
                <>
                  <WifiOff className="h-6 w-6 text-red-600" />
                  <div>
                    <p className="font-medium text-red-600">Getrennt</p>
                    <p className="text-sm text-muted-foreground">
                      Automatische Wiederverbindung läuft...
                    </p>
                  </div>
                  <Badge variant="destructive" className="sm:ml-auto">
                    Offline
                  </Badge>
                </>
              )}
            </div>
          </CardContent>
        </Card>

        <Tabs defaultValue="overview" className="space-y-4">
          <TabsList className="grid h-auto grid-cols-2 gap-2 rounded-lg bg-muted/50 p-2 md:grid-cols-4">
            <TabsTrigger value="overview">Übersicht</TabsTrigger>
            <TabsTrigger value="notifications">
              <Bell className="mr-2 h-4 w-4" />
              Benachrichtigungen
            </TabsTrigger>
            <TabsTrigger value="presence">
              <Users className="mr-2 h-4 w-4" />
              Team-Präsenz
            </TabsTrigger>
            <TabsTrigger value="activity">
              <Activity className="mr-2 h-4 w-4" />
              Aktivitäten
            </TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <Card>
                <CardHeader>
                  <Bell className="mb-2 h-8 w-8 text-blue-600" />
                  <CardTitle>Live Benachrichtigungen</CardTitle>
                  <CardDescription>
                    Echtzeit-Benachrichtigungen für wichtige Ereignisse
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Button onClick={sendTestNotification} className="w-full">
                    Test-Benachrichtigung senden
                  </Button>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <Users className="mb-2 h-8 w-8 text-green-600" />
                  <CardTitle>Team-Präsenz</CardTitle>
                  <CardDescription>
                    Sehen Sie, wer gerade online ist
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    <TeamPresence />
                    <Button
                      onClick={broadcastOnlineStatus}
                      variant="outline"
                      className="mt-2 w-full"
                    >
                      Online-Status senden
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <MessageSquare className="mb-2 h-8 w-8 text-purple-600" />
                  <CardTitle>Team-Chat</CardTitle>
                  <CardDescription>
                    Echtzeit-Messaging zwischen Teammitgliedern
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="mb-2 text-sm text-muted-foreground">
                    Klicken Sie auf den Chat-Button unten rechts.
                  </p>
                  <Badge variant="secondary">
                    <MessageCircle className="mr-1 h-3 w-3" />
                    Immer verfügbar
                  </Badge>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Test-Events senden</CardTitle>
                <CardDescription>
                  Simulieren Sie verschiedene Ereignisse, um Live-Updates zu
                  testen.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  <Button onClick={sendTestNotification} variant="outline">
                    Benachrichtigung
                  </Button>
                  <Button onClick={sendProjectUpdate} variant="outline">
                    Projekt-Update
                  </Button>
                  <Button onClick={sendInvoiceUpdate} variant="outline">
                    Rechnung bezahlt
                  </Button>
                  <Button onClick={broadcastOnlineStatus} variant="outline">
                    Online-Status
                  </Button>
                </div>
                {testEventSent && (
                  <Badge variant="default" className="mt-3">
                    Event gesendet
                  </Badge>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="notifications" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Live-Benachrichtigungen testen</CardTitle>
                <CardDescription>
                  Benachrichtigungen erscheinen in der Sidebar und als Toast.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-2">
                  <Button onClick={sendTestNotification}>
                    Test-Benachrichtigung senden
                  </Button>
                  <Button onClick={sendProjectUpdate} variant="secondary">
                    Projekt-Update senden
                  </Button>
                  <Button onClick={sendInvoiceUpdate} variant="secondary">
                    Rechnungs-Update senden
                  </Button>
                </div>
                <LiveNotifications />
                <div className="rounded-lg bg-muted p-4">
                  <p className="text-sm">
                    <strong>Tipp:</strong> Öffnen Sie die Benachrichtigungen in
                    der Sidebar, um alle Events zu sehen.
                  </p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="presence">
            <Card>
              <CardHeader>
                <CardTitle>Team-Präsenz</CardTitle>
                <CardDescription>
                  Sehen Sie in Echtzeit, welche Teammitglieder online sind.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-4 rounded-lg bg-muted p-4">
                  <TeamPresence />
                </div>
                <Button onClick={broadcastOnlineStatus} className="w-full">
                  Online-Status broadcasten
                </Button>
                <div className="space-y-2 text-sm text-muted-foreground">
                  <p>
                    <strong>Features:</strong>
                  </p>
                  <ul className="list-inside list-disc space-y-1">
                    <li>Echtzeit Online/Offline Status</li>
                    <li>Typing-Indikatoren</li>
                    <li>Avatar-Anzeige</li>
                    <li>Anzahl online Benutzer</li>
                  </ul>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="activity">
            <LiveActivityFeed />
          </TabsContent>
        </Tabs>

        <FloatingChatButton />
      </div>
    </LayoutWithSidebar>
  );
}

export default RealtimeDemoPage;
