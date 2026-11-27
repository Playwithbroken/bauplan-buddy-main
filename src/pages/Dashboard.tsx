import React from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DashboardFullSkeleton } from "@/components/skeletons/DashboardSkeletons";
import { LiveMetricsWidget } from "@/components/dashboard/LiveMetricsWidget";
import { InsightsPanel } from "@/components/ai/InsightsPanel";
import { AutomationCards } from "@/components/ai/AutomationCards";
import { RiskRadar } from "@/components/ai/RiskRadar";
import { TemplateWizard } from "@/components/ai/TemplateWizard";
import { automationService } from "@/services/automationService";
import { aiInsightsService } from "@/services/aiInsightsService";
import {
  Calendar,
  FolderOpen,
  FileText,
  Users,
  Shield,
  UserPlus,
  Rocket,
  X,
  CheckCircle,
} from "lucide-react";
import { LayoutWithSidebar } from "@/components/LayoutWithSidebar";
import { useDashboardPageState } from "@/components/dashboard/useDashboardPageState";
import { DashboardWidget } from "@/components/dashboard/DashboardWidget";
import { LayoutGrid, Save, RotateCcw, Plus } from "lucide-react";
import {
  DragDropContext,
  Droppable,
  Draggable,
} from "@hello-pangea/dnd";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  MultiWindowDialog,
  DialogDescription,
} from "@/components/ui/dialog";
import { DialogFrame } from "@/components/ui/dialog-frame";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { PageHeaderCard } from "@/components/ui/page-patterns";

const Dashboard = () => {
  const { user, logout, hasPermission, hasRole } = useAuth();
  const {
    showQuickStart,
    loading,
    configWidget,
    setConfigWidget,
    dismissQuickStart,
    goToTeamInvite,
    goToRoute,
    handleDragEnd,
    closeConfigWidget,
    isEditMode,
    setIsEditMode,
    widgets,
    removeWidget,
    toggleWidget,
    updateWidgetSettings,
    resetConfig,
  } = useDashboardPageState();

  if (!user) return null;

  // Show skeleton while loading
  if (loading) {
    return <DashboardFullSkeleton />;
  }

  const handleLogout = async () => {
    await logout();
  };

  const getRoleColor = (role: string) => {
    switch (role) {
      case "admin":
        return "bg-red-100 text-red-800";
      case "manager":
        return "bg-blue-100 text-blue-800";
      case "user":
        return "bg-green-100 text-green-800";
      case "client":
        return "bg-purple-100 text-purple-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  return (
    <LayoutWithSidebar
      breadcrumbItems={[
        { label: "Home", href: "/dashboard" },
        { label: "Dashboard" },
      ]}
    >
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <PageHeaderCard
          eyebrow="Dashboard"
          title={`Welcome back, ${user?.name || user?.firstName || "Admin"}!`}
          description="Here's what's happening across your projects, team and daily operations."
          actions={
            isEditMode ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={resetConfig}
                  className="gap-2"
                >
                  <RotateCcw className="h-4 w-4" /> Reset
                </Button>
                <Button
                  variant="default"
                  size="sm"
                  onClick={() => setIsEditMode(false)}
                  className="gap-2 bg-green-600 hover:bg-green-700"
                >
                  <Save className="h-4 w-4" /> Save Layout
                </Button>
              </>
            ) : (
              <div className="flex gap-2">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" className="gap-2">
                      <Plus className="h-4 w-4" /> Add Widget
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuLabel>Available Widgets</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {widgets.map((w) => (
                      <DropdownMenuItem
                        key={w.id}
                        onClick={() => toggleWidget(w.id)}
                        className="flex justify-between items-center"
                      >
                        <span className="capitalize">
                          {w.id.replace(/([A-Z])/g, " $1")}
                        </span>
                        {w.visible && (
                          <CheckCircle className="h-4 w-4 text-green-500" />
                        )}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsEditMode(true)}
                  className="gap-2"
                >
                  <LayoutGrid className="h-4 w-4" /> Customize
                </Button>
              </div>
            )
          }
        />

        {/* Render Widgets Dynamically */}
        <DragDropContext onDragEnd={handleDragEnd}>
          <Droppable droppableId="dashboard-widgets">
            {(provided) => (
              <div
                {...provided.droppableProps}
                ref={provided.innerRef}
                className="space-y-6"
              >
                {widgets
                  .filter((w) => w.visible)
                  .sort((a, b) => a.order - b.order)
                  .map((widget, index) => (
                    <Draggable
                      key={widget.id}
                      draggableId={widget.id}
                      index={index}
                      isDragDisabled={!isEditMode}
                    >
                      {(provided, snapshot) => (
                        <div
                          ref={provided.innerRef}
                          {...provided.draggableProps}
                          className={cn(snapshot.isDragging && "z-50")}
                        >
                          <DashboardWidget
                            title={widget.id
                              .replace(/([A-Z])/g, " $1")
                              .toUpperCase()}
                            isEditable={isEditMode}
                            onRemove={() => removeWidget(widget.id)}
                            onConfig={() => setConfigWidget(widget.id)}
                            compact={widget.settings?.compact}
                            dragHandleProps={provided.dragHandleProps}
                          >
                            {widget.id === "welcome" && showQuickStart && (
                              <Card className="border-2 border-blue-200 bg-gradient-to-r from-blue-50 to-purple-50 shadow-sm dark:border-blue-800 dark:from-blue-950 dark:to-purple-950">
                                <CardContent className="pt-6">
                                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                                    <div className="flex flex-1 items-start space-x-4">
                                      <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center flex-shrink-0">
                                        <Rocket className="h-6 w-6 text-white" />
                                      </div>
                                      <div className="flex-1">
                                        <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-2">
                                          🎉 Willkommen bei Bauplan Buddy
                                        </h3>
                                        <p className="text-gray-700 dark:text-gray-300 mb-4">
                                          Laden Sie jetzt Ihre Mitarbeiter ein,
                                          um gemeinsam an Projekten zu arbeiten.
                                        </p>
                                        <div className="flex flex-wrap gap-3">
                                          <Button
                                            onClick={goToTeamInvite}
                                            className="bg-blue-600 hover:bg-blue-700 text-white"
                                          >
                                            <UserPlus className="h-4 w-4 mr-2" />
                                            Mitarbeiter einladen
                                          </Button>
                                          <Button
                                            variant="outline"
                                            onClick={dismissQuickStart}
                                            className="border-gray-300 dark:border-gray-600"
                                          >
                                            Später
                                          </Button>
                                        </div>
                                      </div>
                                    </div>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={dismissQuickStart}
                                      className="self-start lg:ml-4 hover:bg-white/50 dark:hover:bg-gray-800/50"
                                      aria-label="Quickstart ausblenden"
                                    >
                                      <X className="h-4 w-4" />
                                    </Button>
                                  </div>
                                </CardContent>
                              </Card>
                            )}
                                                        {widget.id === "metrics" && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                                {[
                                  {
                                    title: "Aktive Projekte",
                                    value: 12,
                                    change: +15,
                                    icon: FolderOpen,
                                    gradient: "from-blue-500 to-blue-700",
                                    bg: "bg-blue-50 dark:bg-blue-950",
                                    text: "text-blue-700 dark:text-blue-300",
                                    sub: "ggü. Vormonat",
                                  },
                                  {
                                    title: "Termine heute",
                                    value: 8,
                                    change: +2,
                                    icon: Calendar,
                                    gradient: "from-purple-500 to-purple-700",
                                    bg: "bg-purple-50 dark:bg-purple-950",
                                    text: "text-purple-700 dark:text-purple-300",
                                    sub: "Neu diese Woche",
                                  },
                                  {
                                    title: "Offene Dokumente",
                                    value: 5,
                                    change: -12,
                                    icon: FileText,
                                    gradient: "from-orange-500 to-orange-700",
                                    bg: "bg-orange-50 dark:bg-orange-950",
                                    text: "text-orange-700 dark:text-orange-300",
                                    sub: "Warten auf Freigabe",
                                  },
                                  ...(hasRole(["admin", "manager"])
                                    ? [
                                        {
                                          title: "Teammitglieder",
                                          value: 24,
                                          change: +9,
                                          icon: Users,
                                          gradient: "from-emerald-500 to-emerald-700",
                                          bg: "bg-emerald-50 dark:bg-emerald-950",
                                          text: "text-emerald-700 dark:text-emerald-300",
                                          sub: "Hinzugefügt diese Woche",
                                        },
                                      ]
                                    : []),
                                ].map((stat) => (
                                  <div
                                    key={stat.title}
                                    className={`relative overflow-hidden rounded-2xl border shadow-sm hover:shadow-md transition-shadow ${stat.bg} p-5`}
                                  >
                                    <div className="flex items-center justify-between mb-3">
                                      <span className="text-sm font-medium text-muted-foreground">{stat.title}</span>
                                      <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${stat.gradient} flex items-center justify-center shadow-md`}>
                                        <stat.icon className="h-5 w-5 text-white" />
                                      </div>
                                    </div>
                                    <div className="text-3xl font-bold text-foreground mb-1">{stat.value}</div>
                                    <div className={`flex items-center gap-1 text-xs font-medium ${stat.change >= 0 ? "text-emerald-600" : "text-red-500"}`}>
                                      {stat.change >= 0 ? (
                                        <svg className="h-3 w-3" viewBox="0 0 12 12" fill="currentColor"><path d="M6 2l4 6H2z"/></svg>
                                      ) : (
                                        <svg className="h-3 w-3" viewBox="0 0 12 12" fill="currentColor"><path d="M6 10L2 4h8z"/></svg>
                                      )}
                                      <span>{Math.abs(stat.change)}% {stat.sub}</span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}

                            {widget.id === "insights" && (
                              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                                <InsightsPanel
                                  className="lg:col-span-2"
                                  maxInsights={4}
                                />
                                <AutomationCards
                                  suggestions={automationService.generateSuggestions(
                                    aiInsightsService.generateMockInsights(),
                                  )}
                                />
                              </div>
                            )}

                            {widget.id === "actions" && (
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                {[
                                  {
                                    title: "Kalender",
                                    desc: "Termine verwalten",
                                    icon: Calendar,
                                    gradient: "from-blue-500 to-indigo-600",
                                    href: "/calendar",
                                    label: "Kalender öffnen",
                                  },
                                  {
                                    title: "Projekte",
                                    desc: "Projekte verwalten",
                                    icon: FolderOpen,
                                    gradient: "from-emerald-500 to-teal-600",
                                    href: "/projects",
                                    label: "Projekte öffnen",
                                  },
                                  {
                                    title: "Dokumente",
                                    desc: "Projektdateien & Berichte",
                                    icon: FileText,
                                    gradient: "from-violet-500 to-purple-600",
                                    href: "/documents",
                                    label: "Dokumente öffnen",
                                  },
                                ].map((action) => (
                                  <div
                                    key={action.title}
                                    className="group relative overflow-hidden rounded-2xl border bg-card hover:shadow-lg transition-all duration-200 cursor-pointer hover:-translate-y-0.5"
                                    onClick={() => goToRoute(action.href)}
                                  >
                                    <div className={`h-24 bg-gradient-to-br ${action.gradient} flex items-center justify-center`}>
                                      <action.icon className="h-10 w-10 text-white/90 group-hover:scale-110 transition-transform duration-200" />
                                    </div>
                                    <div className="p-4">
                                      <h3 className="font-semibold text-foreground mb-1">{action.title}</h3>
                                      <p className="text-xs text-muted-foreground mb-3">{action.desc}</p>
                                      <Button className="w-full text-xs h-8" onClick={() => goToRoute(action.href)}>
                                        {action.label}
                                      </Button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}

                            {widget.id === "riskRadar" && (
                              <div className="p-12 border-2 border-dashed rounded-xl flex items-center justify-center bg-slate-50 dark:bg-slate-900">
                                <div className="text-center">
                                  <Shield className="h-10 w-10 text-slate-400 mx-auto mb-2" />
                                  <p className="text-sm font-medium text-slate-500">
                                    Risk Radar (Coming Soon)
                                  </p>
                                </div>
                              </div>
                            )}
                          </DashboardWidget>
                        </div>
                      )}
                    </Draggable>
                  ))}
                {provided.placeholder}
              </div>
            )}
          </Droppable>
        </DragDropContext>

        {/* Permissions Debug (for development) */}
        {process.env.NODE_ENV === "development" && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-5 w-5" />
                User Permissions (Dev Mode)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <div>
                  <strong>Role:</strong> {user.role}
                </div>
                <div>
                  <strong>Permissions:</strong> {user.permissions.join(", ")}
                </div>
                <div>
                  <strong>User ID:</strong> {user.id}
                </div>
                <div>
                  <strong>Email:</strong> {user.email}
                </div>
                <div>
                  <strong>Last Login:</strong>{" "}
                  {user.lastLogin?.toLocaleString()}
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Widget Config Dialog */}
        <MultiWindowDialog
          open={!!configWidget}
          onOpenChange={closeConfigWidget}
        >
          <DialogFrame
            title="Widget konfigurieren"
            width="max-w-xl"
            modal={false}
            onClose={closeConfigWidget}
            footer={
              <Button onClick={closeConfigWidget}>Fertig</Button>
            }
          >
            <DialogDescription className="pb-4">
              Passen Sie das Widget "{configWidget?.replace(/([A-Z])/g, " $1")}"
              an Ihre Bedürfnisse an.
            </DialogDescription>
            <div className="space-y-4 py-4">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label>Kompakt-Modus</Label>
                  <p className="text-xs text-muted-foreground">
                    Weniger Platz beanspruchen
                  </p>
                </div>
                <Switch
                  checked={
                    widgets.find((w) => w.id === configWidget)?.settings
                      ?.compact || false
                  }
                  onCheckedChange={(checked) =>
                    configWidget &&
                    updateWidgetSettings(configWidget, { compact: checked })
                  }
                />
              </div>
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label>Echtzeit-Updates</Label>
                  <p className="text-xs text-muted-foreground">
                    Daten automatisch aktualisieren
                  </p>
                </div>
                <Switch
                  checked={
                    widgets.find((w) => w.id === configWidget)?.settings
                      ?.realtime !== false
                  }
                  onCheckedChange={(checked) =>
                    configWidget &&
                    updateWidgetSettings(configWidget, { realtime: checked })
                  }
                />
              </div>
            </div>
          </DialogFrame>
        </MultiWindowDialog>
      </div>
    </LayoutWithSidebar>
  );
};

export default Dashboard;
