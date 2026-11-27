import React from "react";
import { SmartUpload } from "@/components/documents/SmartUpload";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Brain,
  FileText,
  Layers,
  Mic,
  RotateCcw,
  Save,
  Sparkles,
  Zap,
} from "lucide-react";
import { VoiceActionInput } from "@/components/ui/VoiceActionInput";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { DialogFrame } from "@/components/ui/dialog-frame";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useDialogDraft } from "@/hooks/useDialogDraft";
import { useAIFeaturesDemoState } from "@/components/ai/useAIFeaturesDemoState";
import { LayoutWithSidebar } from "@/components/LayoutWithSidebar";

function ProjectDialogDemo({
  id,
  onClose,
}: {
  id: string;
  onClose: () => void;
}) {
  const { data, updateData, clearDraft } = useDialogDraft(`demo-project-${id}`, {
    name: "",
    address: "",
    budget: "",
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogFrame
        title={
          <span className="flex items-center gap-2">
            <Layers className="h-5 w-5" /> Projekt Entwurf #{id}
          </span>
        }
        description="Ziehen und skalieren Sie dieses Fenster wie ein normales App-Fenster."
        width="max-w-xl"
        minWidth={560}
        storageKey={`ai-features-demo-project-${id}`}
        onClose={onClose}
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={clearDraft}
              className="text-destructive hover:text-destructive"
            >
              <RotateCcw className="mr-1 h-3 w-3" /> Verwerfen
            </Button>
            <Button size="sm" onClick={onClose} haptic>
              <Save className="mr-1 h-3 w-3" /> Entwurf speichern
            </Button>
          </div>
        }
      >
        <div className="grid gap-4 py-4">
          <div className="grid gap-2">
            <Label htmlFor={`name-${id}`}>Projektname</Label>
            <Input
              id={`name-${id}`}
              value={data.name}
              onChange={(e) => updateData({ name: e.target.value })}
              placeholder="z.B. Neubau Villa Elbe"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`addr-${id}`}>Anschrift</Label>
            <Input
              id={`addr-${id}`}
              value={data.address}
              onChange={(e) => updateData({ address: e.target.value })}
              placeholder="Musterstraße 1"
            />
          </div>
        </div>
      </DialogFrame>
    </Dialog>
  );
}

export default function AIFeaturesDemo() {
  const {
    extractedData,
    openDialogs,
    handleDataExtracted,
    openDialog,
    closeDialog,
    closeAllDialogs,
  } = useAIFeaturesDemoState();

  return (
    <LayoutWithSidebar
      breadcrumbItems={[
        { label: "Home", href: "/dashboard" },
        { label: "AI Demo" },
      ]}
    >
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-sky-100 px-4 py-6 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-8">
          <div className="space-y-4 text-center">
            <div className="inline-flex items-center gap-2 rounded-full bg-sky-100 px-4 py-2 dark:bg-sky-900/30">
              <Sparkles className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              <span className="text-sm font-semibold text-sky-600 dark:text-sky-400">
                AI-Powered Features
              </span>
            </div>

            <h1 className="bg-gradient-to-r from-sky-600 via-blue-600 to-emerald-500 bg-clip-text text-4xl font-bold tracking-tight text-transparent sm:text-5xl">
              Intelligent Document Processing
            </h1>

            <p className="mx-auto max-w-2xl text-lg text-muted-foreground">
              Laden Sie Rechnungen, Angebote oder Verträge hoch und lassen Sie
              Inhalte automatisch erkennen, strukturieren und weiterverarbeiten.
            </p>

            <div className="mx-auto max-w-md pt-4">
              <VoiceActionInput
                onAction={(text) => console.log("Voice Command demo:", text)}
              />
              <p className="mt-2 flex items-center justify-center gap-1 text-xs text-muted-foreground">
                <Mic className="h-3 w-3" /> Probier&apos;s mal: &quot;Lade
                Lieferschein für Projekt Hamburg hoch&quot;
              </p>
            </div>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            <Card>
              <CardHeader>
                <Brain className="mb-2 h-10 w-10 text-blue-500" />
                <CardTitle>Smart OCR</CardTitle>
                <CardDescription>
                  Fortschrittliche Texterkennung mit hoher Genauigkeit.
                </CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <FileText className="mb-2 h-10 w-10 text-sky-500" />
                <CardTitle>Auto Extraction</CardTitle>
                <CardDescription>
                  Erkennt Beträge, Daten und Positionen automatisch.
                </CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <Zap className="mb-2 h-10 w-10 text-emerald-500" />
                <CardTitle>Instant Import</CardTitle>
                <CardDescription>
                  Direkte Übernahme mit Confidence Scores und Review.
                </CardDescription>
              </CardHeader>
            </Card>
          </div>

          <Tabs defaultValue="upload" className="w-full space-y-6">
            <TabsList className="grid h-auto w-full grid-cols-1 gap-2 rounded-lg bg-muted/50 p-2 sm:grid-cols-2">
              <TabsTrigger value="upload">Upload & Extract</TabsTrigger>
              <TabsTrigger value="results">Extraction Results</TabsTrigger>
            </TabsList>

            <TabsContent value="upload" className="space-y-6">
              <SmartUpload onDataExtracted={handleDataExtracted} />
            </TabsContent>

            <TabsContent value="results" className="space-y-6">
              {extractedData ? (
                <Card>
                  <CardHeader>
                    <CardTitle>Latest Extraction Results</CardTitle>
                    <CardDescription>
                      Processed {new Date().toLocaleString("de-DE")}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <p className="mb-1 text-sm text-muted-foreground">
                          Document Type
                        </p>
                        <Badge>{extractedData.type}</Badge>
                      </div>
                      <div>
                        <p className="mb-1 text-sm text-muted-foreground">
                          Confidence
                        </p>
                        <Badge variant="outline">
                          {Math.round(extractedData.confidence * 100)}%
                        </Badge>
                      </div>
                      <div>
                        <p className="mb-1 text-sm text-muted-foreground">
                          Processing Time
                        </p>
                        <p className="font-semibold">
                          {(
                            extractedData.metadata.processingTime / 1000
                          ).toFixed(2)}
                          s
                        </p>
                      </div>
                      <div>
                        <p className="mb-1 text-sm text-muted-foreground">
                          OCR Confidence
                        </p>
                        <p className="font-semibold">
                          {Math.round(
                            extractedData.metadata.ocrConfidence * 100
                          )}
                          %
                        </p>
                      </div>
                    </div>

                    <div>
                      <p className="mb-2 text-sm text-muted-foreground">
                        Extracted Text Preview
                      </p>
                      <pre className="max-h-64 overflow-auto rounded-lg bg-muted p-4 text-xs">
                        {extractedData.rawText.slice(0, 500)}
                        {extractedData.rawText.length > 500 && "..."}
                      </pre>
                    </div>
                  </CardContent>
                </Card>
              ) : (
                <Card>
                  <CardContent className="py-12 text-center">
                    <FileText className="mx-auto mb-4 h-16 w-16 text-muted-foreground" />
                    <p className="mb-2 text-lg font-semibold">No results yet</p>
                    <p className="text-muted-foreground">
                      Upload a document to see extraction results.
                    </p>
                  </CardContent>
                </Card>
              )}
            </TabsContent>
          </Tabs>

          <div className="border-t pt-12 dark:border-slate-800">
            <div className="mb-8 text-center">
              <h2 className="mb-4 text-3xl font-bold">
                Multi-Window & Auto-Save Demo
              </h2>
              <p className="text-muted-foreground">
                Öffnen Sie mehrere Fenster gleichzeitig, verschieben Sie diese
                und sehen Sie, wie Eingaben automatisch in IndexedDB gespeichert
                werden.
              </p>
            </div>

            <div className="mb-12 flex flex-col justify-center gap-4 sm:flex-row">
              <Button
                variant="outline"
                size="lg"
                className="border-2 border-blue-200 bg-white/60 backdrop-blur-sm dark:border-blue-800"
                onClick={openDialog}
                haptic
              >
                <Layers className="mr-3 h-5 w-5 text-blue-500" />
                Neues Fenster öffnen
              </Button>

              {openDialogs.length > 0 && (
                <Button
                  variant="ghost"
                  onClick={closeAllDialogs}
                  className="text-muted-foreground"
                >
                  Alle schließen
                </Button>
              )}
            </div>

            {openDialogs.map((id) => (
              <ProjectDialogDemo
                key={id}
                id={id}
                onClose={() => closeDialog(id)}
              />
            ))}
          </div>

          <Card className="border-2 border-sky-200 dark:border-sky-800">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-sky-500" />
                How It Works
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-start gap-3">
                <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-blue-100 dark:bg-blue-900">
                  <span className="text-sm font-bold text-blue-600 dark:text-blue-400">
                    1
                  </span>
                </div>
                <div>
                  <p className="font-semibold">Upload Document</p>
                  <p className="text-sm text-muted-foreground">
                    Drag & drop oder Klick-Upload für PDF-, JPG- oder PNG-Dateien.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-sky-100 dark:bg-sky-900">
                  <span className="text-sm font-bold text-sky-600 dark:text-sky-400">
                    2
                  </span>
                </div>
                <div>
                  <p className="font-semibold">AI Analysis</p>
                  <p className="text-sm text-muted-foreground">
                    OCR extrahiert Text und AI erkennt Dokumenttyp und Schlüsselfelder.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900">
                  <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                    3
                  </span>
                </div>
                <div>
                  <p className="font-semibold">Review & Import</p>
                  <p className="text-sm text-muted-foreground">
                    Prüfen Sie erkannte Daten mit Confidence Scores und übernehmen
                    Sie sie direkt ins System.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </LayoutWithSidebar>
  );
}
