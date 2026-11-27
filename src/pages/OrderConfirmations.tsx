import React from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../components/ui/card";
import { Button } from "../components/ui/button";
import { PageSkeleton } from "@/components/skeletons/PageSkeleton";
import { usePageLoading } from "@/hooks/usePageLoading";
import { Input } from "../components/ui/input";
import { Badge } from "../components/ui/badge";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../components/ui/tabs";
import AdvancedFilterDialog from "../components/AdvancedFilterDialog";
import { useWorkflowDocumentUpload } from "@/hooks/useWorkflowDocumentUpload";
import { slugifyCounterparty } from "@/utils/documentUpload";
import {
  Dialog,
} from "../components/ui/dialog";
import { DialogFrame } from "../components/ui/dialog-frame";
import {
  Search,
  FileText,
  Eye,
  Edit,
  Download,
  Mail,
  Trash2,
  CheckCircle,
  Clock,
  XCircle,
  AlertCircle,
  Euro,
  Calendar,
  User,
  Building,
  Filter,
  Plus,
  RefreshCw,
  Upload,
  Send,
  MoreHorizontal,
  TrendingUp,
  Activity,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../components/ui/dropdown-menu";
import OrderConfirmationStatusService, {
  OrderConfirmationStatus,
} from "../services/orderConfirmationStatusService";
import { OrderConfirmationStatusManager } from "../components/status/OrderConfirmationStatusManager";
import { useToast } from "../hooks/use-toast";
import { LayoutWithSidebar } from "@/components/LayoutWithSidebar";
import { PageHeaderCard, PageKpiGrid } from "@/components/ui/page-patterns";
import {
  type OrderConfirmation,
  useOrderConfirmationsPageState,
} from "@/components/order-confirmation/useOrderConfirmationsPageState";

const OrderConfirmations = () => {
  const { loading } = usePageLoading({ delay: 600 });
  const { toast } = useToast();
  const statusService = OrderConfirmationStatusService.getInstance();

  const {
    activeTab,
    setActiveTab,
    searchTerm,
    setSearchTerm,
    statusFilter,
    setStatusFilter,
    selectedConfirmations,
    selectedConfirmationForStatus,
    showStatusDialog,
    showFilterDialog,
    setShowFilterDialog,
    setAdvancedFilter,
    filteredConfirmations,
    stats,
    recentStatusChanges,
    confirmationRate,
    toggleConfirmationSelection,
    openStatusDialog,
    closeStatusDialog,
    handleBulkAction,
  } = useOrderConfirmationsPageState();

  const {
    inputProps: uploadInputProps,
    startUpload: startWorkflowUpload,
    uploadedDocuments,
    isUploadingForKey,
  } = useWorkflowDocumentUpload();

  if (loading) return <PageSkeleton type="table" />;

  const handleOrderUpload = (confirmation: OrderConfirmation) => {
    startWorkflowUpload({
      key: confirmation.number,
      context: {
        workflowType: "bestellung",
        workflowId: confirmation.number,
        counterpartyType: "kunde",
        counterpartyId: slugifyCounterparty(confirmation.customerName),
        customerId: confirmation.customerId,
      },
      metadata: {
        name: `${confirmation.number}_${confirmation.customerName.replace(/\s+/g, "_")}`,
        description: `Bestellung ${confirmation.number} fuer ${confirmation.customerName}`,
        tags: ["bestellung", confirmation.number],
      },
      successMessage: `Dokument der Bestellung ${confirmation.number} zugeordnet.`,
    });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "confirmed":
        return "default";
      case "sent":
        return "secondary";
      case "draft":
        return "outline";
      case "cancelled":
        return "destructive";
      default:
        return "outline";
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case "confirmed":
        return "Bestätigt";
      case "sent":
        return "Versendet";
      case "draft":
        return "Entwurf";
      case "cancelled":
        return "Storniert";
      default:
        return "Unbekannt";
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "confirmed":
        return <CheckCircle className="h-4 w-4" />;
      case "sent":
        return <Clock className="h-4 w-4" />;
      case "draft":
        return <Edit className="h-4 w-4" />;
      case "cancelled":
        return <XCircle className="h-4 w-4" />;
      default:
        return <AlertCircle className="h-4 w-4" />;
    }
  };


  return (
    <LayoutWithSidebar
      breadcrumbItems={[
        { label: "Home", href: "/dashboard" },
        { label: "Auftragsbestätigungen" },
      ]}
    >
      <div className="mx-auto min-h-screen w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <input {...uploadInputProps} />
        <PageHeaderCard
          className="mb-8"
          eyebrow="Vertrieb"
          title="Auftragsbest??tigungen"
          description="Verwaltung und ??bersicht aller Auftragsbest??tigungen."
        />

        {/* Stats Cards */}
        <PageKpiGrid className="mb-8 xl:grid-cols-5">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Gesamt</CardTitle>
              <FileText className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.total}</div>
              <p className="text-xs text-muted-foreground">
                Auftragsbest??tigungen
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Best??tigt</CardTitle>
              <CheckCircle className="h-4 w-4 text-green-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.confirmed}</div>
              <p className="text-xs text-green-600">
                ???{stats.confirmedValue.toLocaleString()}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Versendet</CardTitle>
              <Send className="h-4 w-4 text-blue-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.sent}</div>
              <p className="text-xs text-muted-foreground">
                Warten auf Best??tigung
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Entw??rfe</CardTitle>
              <Edit className="h-4 w-4 text-orange-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.draft}</div>
              <p className="text-xs text-muted-foreground">
                Noch nicht versendet
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Gesamtwert</CardTitle>
              <Euro className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                ???{stats.totalValue.toLocaleString()}
              </div>
              <p className="text-xs text-muted-foreground">Aller Auftr??ge</p>
            </CardContent>
          </Card>
        </PageKpiGrid>

        {/* Main Content */}
        <Tabs
          value={activeTab}
          onValueChange={setActiveTab}
          className="space-y-6"
        >
          <TabsList className="grid h-auto w-full grid-cols-1 gap-2 rounded-lg bg-muted/50 p-2 md:grid-cols-3">
            <TabsTrigger
              value="overview"
              className="rounded-md px-4 py-3 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:shadow-sm"
            >
              Übersicht
            </TabsTrigger>
            <TabsTrigger
              value="tracking"
              className="rounded-md px-4 py-3 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:shadow-sm"
            >
              Status-Tracking
            </TabsTrigger>
            <TabsTrigger
              value="analytics"
              className="rounded-md px-4 py-3 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:shadow-sm"
            >
              Auswertungen
            </TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
            {/* Search and Filter */}
            <Card>
              <CardHeader>
                <CardDescription>
                  Alle Auftragsbestätigungen im Überblick
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="mb-6 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                  <div className="flex flex-1 flex-col gap-3 md:flex-row md:items-center">
                    <div className="relative flex-1 max-w-md">
                      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 transform text-gray-400" />
                      <Input
                        placeholder="Auftragsbestätigungen durchsuchen..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-10"
                      />
                    </div>
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="all">Alle Status</option>
                      <option value="draft">Entwürfe</option>
                      <option value="sent">Versendet</option>
                      <option value="confirmed">Bestätigt</option>
                      <option value="cancelled">Storniert</option>
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {selectedConfirmations.length > 0 && (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleBulkAction("send")}
                        >
                          <Mail className="h-4 w-4 mr-2" />
                          Bulk Versenden ({selectedConfirmations.length})
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleBulkAction("export")}
                        >
                          <Download className="h-4 w-4 mr-2" />
                          Exportieren
                        </Button>
                      </>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setShowFilterDialog(true)}
                    >
                      <Filter className="h-4 w-4 mr-2" />
                      Filter
                    </Button>
                    <Button variant="outline" size="sm">
                      <RefreshCw className="h-4 w-4 mr-2" />
                      Aktualisieren
                    </Button>
                  </div>
                </div>

                {/* Order Confirmations List */}
                <div className="space-y-4">
                  {filteredConfirmations.map((confirmation) => (
                    <div
                      key={confirmation.id}
                      className="border border-gray-200 dark:border-gray-700 rounded-lg p-6 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-750 transition-colors"
                    >
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center space-x-4">
                          <input
                            type="checkbox"
                            checked={selectedConfirmations.includes(
                              confirmation.id
                            )}
                            onChange={(e) => {
                              toggleConfirmationSelection(confirmation.id, e.target.checked)
                            }}
                            className="rounded border-gray-300"
                          />
                          <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-blue-600 rounded-lg flex items-center justify-center">
                            <FileText className="h-6 w-6 text-white" />
                          </div>
                          <div>
                            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                              {confirmation.number}
                            </h3>
                            <p className="text-sm text-muted-foreground">
                              {confirmation.customerName} •{" "}
                              {confirmation.projectName}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center space-x-4">
                          <div className="text-right">
                            <p className="text-2xl font-bold">
                              €{confirmation.total.toLocaleString()}
                            </p>
                            <p className="text-sm text-muted-foreground">
                              Lieferung:{" "}
                              {new Date(
                                confirmation.deliveryDate
                              ).toLocaleDateString("de-DE")}
                            </p>
                          </div>
                          <Badge
                            variant={getStatusColor(confirmation.status)}
                            className="flex items-center gap-2 shadow-sm"
                          >
                            {getStatusIcon(confirmation.status)}
                            {getStatusText(confirmation.status)}
                          </Badge>
                        </div>
                      </div>
                      {uploadedDocuments[confirmation.number] && (
                        <div className="mt-2 text-xs text-muted-foreground">
                          Zuletzt hochgeladen:{" "}
                          {uploadedDocuments[confirmation.number]}
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4 text-sm text-gray-700 dark:text-gray-300">
                        <div className="flex items-center space-x-2">
                          <User className="h-4 w-4 text-gray-400" />
                          <span>{confirmation.customerName}</span>
                        </div>
                        <div className="flex items-center space-x-2">
                          <Building className="h-4 w-4 text-gray-400" />
                          <span>{confirmation.projectName}</span>
                        </div>
                        <div className="flex items-center space-x-2">
                          <Calendar className="h-4 w-4 text-gray-400" />
                          <span>
                            Erstellt:{" "}
                            {new Date(confirmation.date).toLocaleDateString(
                              "de-DE"
                            )}
                          </span>
                        </div>
                        <div className="flex items-center space-x-2">
                          <FileText className="h-4 w-4 text-gray-400" />
                          <span>Angebot: {confirmation.quoteReference}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between">
                        <div className="text-sm text-muted-foreground">
                          {confirmation.positions} Positionen •
                          {confirmation.sentAt &&
                            ` Versendet: ${new Date(
                              confirmation.sentAt
                            ).toLocaleDateString("de-DE")}`}
                          {confirmation.confirmedAt &&
                            ` • Bestätigt: ${new Date(
                              confirmation.confirmedAt
                            ).toLocaleDateString("de-DE")}`}
                        </div>
                        <div className="flex space-x-2">
                          <Button variant="outline" size="sm">
                            <Eye className="h-4 w-4 mr-2" />
                            Anzeigen
                          </Button>

                          {/* Status-based actions */}
                          {statusService.isEditable(
                            confirmation.status as OrderConfirmationStatus
                          ) && (
                            <Button variant="outline" size="sm">
                              <Edit className="h-4 w-4 mr-2" />
                              Bearbeiten
                            </Button>
                          )}

                          {statusService.isSendable(
                            confirmation.status as OrderConfirmationStatus
                          ) && (
                            <Button variant="outline" size="sm">
                              <Mail className="h-4 w-4 mr-2" />
                              Versenden
                            </Button>
                          )}

                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleOrderUpload(confirmation)}
                            disabled={isUploadingForKey(confirmation.number)}
                          >
                            <Upload className="h-4 w-4 mr-2" />
                            {isUploadingForKey(confirmation.number)
                              ? "Laedt..."
                              : "Dokument"}
                          </Button>
                          <Button variant="outline" size="sm">
                            <Download className="h-4 w-4 mr-2" />
                            PDF
                          </Button>

                          {/* More actions dropdown */}
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="outline" size="sm">
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuLabel>Aktionen</DropdownMenuLabel>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() => {
                                  openStatusDialog(confirmation);
                                }}
                              >
                                <Activity className="h-4 w-4 mr-2" />
                                Status ändern
                              </DropdownMenuItem>
                              {statusService.isCancellable(
                                confirmation.status as OrderConfirmationStatus
                              ) && (
                                <DropdownMenuItem className="text-red-600">
                                  <Trash2 className="h-4 w-4 mr-2" />
                                  Stornieren
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </div>
                    </div>
                  ))}

                  {filteredConfirmations.length === 0 && (
                    <div className="text-center py-12">
                      <FileText className="h-12 w-12 mx-auto mb-4 text-gray-400" />
                      <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">
                        Keine Auftragsbestätigungen gefunden
                      </h3>
                      <p className="text-gray-500">
                        {searchTerm || statusFilter !== "all"
                          ? "Versuchen Sie eine andere Suche oder Filter-Einstellung."
                          : "Es wurden noch keine Auftragsbestätigungen erstellt."}
                      </p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="tracking" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Status-Tracking</CardTitle>
                <CardDescription>
                  Verfolgen Sie den Status Ihrer Auftragsbestätigungen
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-6">
                  {/* Status Flow Diagram */}
                  <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-6">
                    <h4 className="font-semibold mb-4">
                      Auftragsbestätigungs-Workflow
                    </h4>
                    <div className="flex items-center justify-between">
                      <div className="flex flex-col items-center space-y-2">
                        <div className="w-12 h-12 bg-orange-500 rounded-full flex items-center justify-center">
                          <Edit className="h-6 w-6 text-white" />
                        </div>
                        <span className="text-sm font-medium">Entwurf</span>
                        <span className="text-xs text-muted-foreground">
                          {stats.draft} Bestätigungen
                        </span>
                      </div>
                      <div className="flex-1 h-px bg-gray-300 mx-4"></div>
                      <div className="flex flex-col items-center space-y-2">
                        <div className="w-12 h-12 bg-blue-500 rounded-full flex items-center justify-center">
                          <Send className="h-6 w-6 text-white" />
                        </div>
                        <span className="text-sm font-medium">Versendet</span>
                        <span className="text-xs text-muted-foreground">
                          {stats.sent} Bestätigungen
                        </span>
                      </div>
                      <div className="flex-1 h-px bg-gray-300 mx-4"></div>
                      <div className="flex flex-col items-center space-y-2">
                        <div className="w-12 h-12 bg-green-500 rounded-full flex items-center justify-center">
                          <CheckCircle className="h-6 w-6 text-white" />
                        </div>
                        <span className="text-sm font-medium">Bestätigt</span>
                        <span className="text-xs text-muted-foreground">
                          {stats.confirmed} Bestätigungen
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Recent Status Changes */}
                  <div>
                    <h4 className="font-semibold mb-4">
                      Aktuelle Statusänderungen
                    </h4>
                    <div className="space-y-3">
                      {orderConfirmations

                        .map((confirmation) => (
                          <div
                            key={confirmation.id}
                            className="flex items-center justify-between p-3 border rounded-lg"
                          >
                            <div className="flex items-center space-x-3">
                              {getStatusIcon(confirmation.status)}
                              <div>
                                <p className="font-medium">
                                  {confirmation.number}
                                </p>
                                <p className="text-sm text-muted-foreground">
                                  {confirmation.customerName}
                                </p>
                              </div>
                            </div>
                            <div className="text-right">
                              <Badge
                                variant={getStatusColor(confirmation.status)}
                                className="shadow-sm"
                              >
                                {getStatusText(confirmation.status)}
                              </Badge>
                              <p className="text-xs text-muted-foreground mt-1">
                                {confirmation.status === "sent" &&
                                  confirmation.sentAt &&
                                  `Versendet: ${new Date(
                                    confirmation.sentAt
                                  ).toLocaleDateString("de-DE")}`}
                                {confirmation.status === "confirmed" &&
                                  confirmation.confirmedAt &&
                                  `Bestätigt: ${new Date(
                                    confirmation.confirmedAt
                                  ).toLocaleDateString("de-DE")}`}
                              </p>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="analytics" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>Bestätigungsrate</CardTitle>
                  <CardDescription>
                    Verhältnis von versendeten zu bestätigten Aufträgen
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span>Bestätigungsrate:</span>
                      <span className="text-2xl font-bold">
                        {confirmationRate}
                        %
                      </span>
                    </div>
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span>Bestätigt:</span>
                        <span>
                          {stats.confirmed} von {stats.sent + stats.confirmed}
                        </span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className="bg-green-600 h-2 rounded-full"
                          style={{
                            width: `${
                              confirmationRate
                            }%`,
                          }}
                        ></div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Durchschnittliche Bearbeitungszeit</CardTitle>
                  <CardDescription>
                    Zeit von Erstellung bis Bestätigung
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span>Durchschnitt:</span>
                      <span className="text-2xl font-bold">3,2 Tage</span>
                    </div>
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span>Schnellste Bestätigung:</span>
                        <span>1 Tag</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span>Längste Bestätigung:</span>
                        <span>7 Tage</span>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Workflow-Effizienz</CardTitle>
                  <CardDescription>
                    Optimierungspotentiale im Bestätigungsprozess
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span>Automatisierungsgrad:</span>
                      <span className="text-2xl font-bold">67%</span>
                    </div>
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span>Manuelle Eingriffe:</span>
                        <span>{stats.total - stats.confirmed} Fälle</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span>Optimierungspotential:</span>
                        <span className="text-green-600">Hoch</span>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>

        {/* Status Management Dialog */}
        {selectedConfirmationForStatus && (
            <Dialog open={showStatusDialog} onOpenChange={(open) => !open && closeStatusDialog()}>
            <DialogFrame
              title={`Status verwalten - ${selectedConfirmationForStatus.number}`}
              width="max-w-5xl"
              minWidth={860}
              onClose={closeStatusDialog}
              footer={
                <Button
                  variant="outline"
                  onClick={closeStatusDialog}
                >
                  Schliessen
                </Button>
              }
            >
              <OrderConfirmationStatusManager
                orderConfirmationId={selectedConfirmationForStatus.id}
                currentStatus={
                  selectedConfirmationForStatus.status as OrderConfirmationStatus
                }
                onStatusChange={(newStatus, event) => {
                  // Update the confirmation in the list (in a real app, this would update the database)
                  console.log("Status changed:", { newStatus, event });
                  toast({
                    title: "Status aktualisiert",
                    description: `Auftragsbestätigung ${
                      selectedConfirmationForStatus.number
                    } wurde zu "${
                      statusService.getStatusInfo(newStatus).label
                    }" geändert`,
                  });
                  closeStatusDialog();
                }}
                showHistory={true}
                context={{
                  hasPositions: selectedConfirmationForStatus.positions > 0,
                  hasCustomerEmail:
                    !!selectedConfirmationForStatus.customerEmail,
                  customerConfirmation:
                    selectedConfirmationForStatus.status === "confirmed",
                }}
              />
            </DialogFrame>
          </Dialog>
        )}
        {/* Advanced Filter Dialog */}
        <AdvancedFilterDialog
          isOpen={showFilterDialog}
          onClose={() => setShowFilterDialog(false)}
          onSave={(filter) => {
            setAdvancedFilter(filter);
            setShowFilterDialog(false);
          }}
          title="Erweiterten Filter konfigurieren"
        />
      </div>
    </LayoutWithSidebar>
  );
};

export default OrderConfirmations;
