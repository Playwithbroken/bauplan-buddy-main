import React from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { EquipmentProfileDialog } from "@/components/resources/EquipmentProfileDialog";
import { MaintenanceScheduleDialog } from "@/components/resources/MaintenanceScheduleDialog";
import { ResourceAnalytics } from "@/components/resources/ResourceAnalytics";
import {
  ResourceDashboardSkeleton,
  ResourceEquipmentListSkeleton,
  ResourceAnalyticsSkeleton,
  ResourceStatsCardSkeleton,
  ResourceAvailabilityCalendarSkeleton,
} from "@/components/resources/ResourceSkeletons";
import {
  Plus,
  Edit,
  Search,
  Calendar,
  MapPin,
  Target,
  Wrench,
  Truck,
  HardHat,
  Hammer,
  Construction,
  Package,
  BarChart3,
  AlertTriangle,
  CheckCircle2,
  Activity,
  TrendingUp,
  DollarSign,
  Clock,
} from "lucide-react";
import { LayoutWithSidebar } from "@/components/LayoutWithSidebar";
import {
  type Equipment,
  useResourcesPageState,
} from "@/components/resources/useResourcesPageState";
import { PageHeaderCard, PageKpiGrid } from "@/components/ui/page-patterns";

const Resources = () => {
  const {
    activeTab,
    setActiveTab,
    searchTerm,
    setSearchTerm,
    categoryFilter,
    setCategoryFilter,
    statusFilter,
    setStatusFilter,
    isLoading,
    isEquipmentDialogOpen,
    setIsEquipmentDialogOpen,
    selectedEquipment,
    isMaintenanceDialogOpen,
    setIsMaintenanceDialogOpen,
    equipment,
    filteredEquipment,
    analytics,
    handleAddEquipment,
    handleEditEquipment,
    handleEquipmentSuccess,
    handleOpenMaintenanceSchedule,
  } = useResourcesPageState();

  // Helper functions
  const getStatusColor = (status: string) => {
    const colors = {
      available:
        "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300",
      "in-use": "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300",
      maintenance:
        "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300",
      broken: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300",
    };
    return colors[status as keyof typeof colors] || "bg-gray-100 text-gray-800";
  };

  const getStatusText = (status: string) => {
    const texts = {
      available: "Verfügbar",
      "in-use": "Im Einsatz",
      maintenance: "Wartung",
      broken: "Defekt",
    };
    return texts[status as keyof typeof texts] || status;
  };

  const getCategoryIcon = (category: string) => {
    const icons = {
      vehicle: <Truck className="h-6 w-6" />,
      tool: <Hammer className="h-6 w-6" />,
      machinery: <Construction className="h-6 w-6" />,
      safety: <HardHat className="h-6 w-6" />,
    };
    return (
      icons[category as keyof typeof icons] || <Package className="h-6 w-6" />
    );
  };

  const getConditionColor = (condition: string) => {
    const colors = {
      excellent: "text-green-600",
      good: "text-blue-600",
      fair: "text-yellow-600",
      poor: "text-red-600",
    };
    return colors[condition as keyof typeof colors] || "text-gray-600";
  };

  // Full page loading skeleton
  if (isLoading) {
    return <ResourceDashboardSkeleton />;
  }

  return (
    <LayoutWithSidebar
      breadcrumbItems={[
        { label: "Home", href: "/dashboard" },
        { label: "Ressourcen" },
      ]}
    >
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Page Header */}
        <div className="mb-8 space-y-2">
          <h1 className="text-3xl font-bold tracking-tight">Ressourcen</h1>
          <p className="text-sm text-muted-foreground">
            Übersicht und Verwaltung aller Baugeräte, Fahrzeuge und Werkzeuge
          </p>
        </div>

        <Tabs
          value={activeTab}
          onValueChange={setActiveTab}
          className="space-y-6"
        >
          <TabsList className="grid h-auto w-full grid-cols-2 gap-2 rounded-lg bg-muted/50 p-2 md:grid-cols-4">
            <TabsTrigger
              value="dashboard"
              className="rounded-md px-4 py-3 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:shadow-sm"
            >
              <Activity className="h-4 w-4 mr-2" />
              Dashboard
            </TabsTrigger>
            <TabsTrigger
              value="equipment"
              className="rounded-md px-4 py-3 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:shadow-sm"
            >
              <Package className="h-4 w-4 mr-2" />
              Ausrüstung
            </TabsTrigger>
            <TabsTrigger
              value="analytics"
              className="rounded-md px-4 py-3 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:shadow-sm"
            >
              <BarChart3 className="h-4 w-4 mr-2" />
              Analytics
            </TabsTrigger>
            <TabsTrigger
              value="maintenance"
              className="rounded-md px-4 py-3 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:shadow-sm"
            >
              <Wrench className="h-4 w-4 mr-2" />
              Wartung
            </TabsTrigger>
          </TabsList>

          {/* Dashboard Tab */}
          <TabsContent value="dashboard" className="space-y-6">
            {/* KPI Cards */}
            <PageKpiGrid>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">
                    Gesamtwert
                  </CardTitle>
                  <DollarSign className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    €{(analytics.totalValue / 1000).toFixed(0)}k
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {analytics.totalCount} Geräte im Bestand
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">
                    Verfügbarkeit
                  </CardTitle>
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {Math.round(analytics.availabilityRate)}%
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {analytics.availableCount} verfügbar
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">
                    Auslastung
                  </CardTitle>
                  <TrendingUp className="h-4 w-4 text-blue-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {analytics.utilizationRate}%
                  </div>
                  <Progress
                    value={analytics.utilizationRate}
                    className="mt-2"
                  />
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Wartung</CardTitle>
                  <AlertTriangle className="h-4 w-4 text-yellow-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {analytics.maintenanceCount}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    In Wartung / Defekt
                  </p>
                </CardContent>
              </Card>
            </PageKpiGrid>

            {/* Status Overview */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>Status Übersicht</CardTitle>
                  <CardDescription>
                    Aktuelle Verteilung nach Status
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <CheckCircle2 className="h-5 w-5 text-green-600" />
                          <span className="text-sm font-medium">Verfügbar</span>
                        </div>
                        <span className="text-sm text-muted-foreground">
                          {analytics.availableCount}
                        </span>
                      </div>
                      <Progress
                        value={
                          (analytics.availableCount / analytics.totalCount) *
                          100
                        }
                        className="h-2"
                      />
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <Activity className="h-5 w-5 text-blue-600" />
                          <span className="text-sm font-medium">
                            Im Einsatz
                          </span>
                        </div>
                        <span className="text-sm text-muted-foreground">
                          {analytics.inUseCount}
                        </span>
                      </div>
                      <Progress
                        value={
                          (analytics.inUseCount / analytics.totalCount) * 100
                        }
                        className="h-2"
                      />
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <Wrench className="h-5 w-5 text-yellow-600" />
                          <span className="text-sm font-medium">Wartung</span>
                        </div>
                        <span className="text-sm text-muted-foreground">
                          {analytics.maintenanceCount}
                        </span>
                      </div>
                      <Progress
                        value={
                          (analytics.maintenanceCount / analytics.totalCount) *
                          100
                        }
                        className="h-2"
                      />
                    </div>

                    {analytics.brokenCount > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-2">
                            <AlertTriangle className="h-5 w-5 text-red-600" />
                            <span className="text-sm font-medium">Defekt</span>
                          </div>
                          <span className="text-sm text-muted-foreground">
                            {analytics.brokenCount}
                          </span>
                        </div>
                        <Progress
                          value={
                            (analytics.brokenCount / analytics.totalCount) * 100
                          }
                          className="h-2"
                        />
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Kategorie Übersicht</CardTitle>
                  <CardDescription>
                    Verteilung nach Gerätekategorie
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <Truck className="h-5 w-5" />
                        <span className="text-sm font-medium">Fahrzeuge</span>
                      </div>
                      <span className="text-sm text-muted-foreground">
                        {analytics.categoryBreakdown.vehicle}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <Construction className="h-5 w-5" />
                        <span className="text-sm font-medium">Maschinen</span>
                      </div>
                      <span className="text-sm text-muted-foreground">
                        {analytics.categoryBreakdown.machinery}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <Hammer className="h-5 w-5" />
                        <span className="text-sm font-medium">Werkzeuge</span>
                      </div>
                      <span className="text-sm text-muted-foreground">
                        {analytics.categoryBreakdown.tool}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <HardHat className="h-5 w-5" />
                        <span className="text-sm font-medium">Sicherheit</span>
                      </div>
                      <span className="text-sm text-muted-foreground">
                        {analytics.categoryBreakdown.safety}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Quick Actions */}
            <Card>
              <CardHeader>
                <CardTitle>Schnellzugriff</CardTitle>
                <CardDescription>Häufig verwendete Aktionen</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-3">
                  <Button onClick={handleAddEquipment}>
                    <Plus className="h-4 w-4 mr-2" />
                    Neue Ausrüstung
                  </Button>
                  <Button
                    variant="outline"
                    onClick={handleOpenMaintenanceSchedule}
                  >
                    <Wrench className="h-4 w-4 mr-2" />
                    Wartungsplan
                  </Button>
                  <Button variant="outline">
                    <Calendar className="h-4 w-4 mr-2" />
                    Einsatzplanung
                  </Button>
                  <Button variant="outline">
                    <BarChart3 className="h-4 w-4 mr-2" />
                    Berichte
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Equipment Tab */}
          <TabsContent value="equipment" className="space-y-6">
            {/* Search and Filters */}
            <Card>
              <CardContent className="pt-6">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="md:col-span-2">
                    <Label htmlFor="search" className="sr-only">
                      Suchen
                    </Label>
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                      <Input
                        id="search"
                        placeholder="Ausrüstung durchsuchen..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-10"
                      />
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="category" className="sr-only">
                      Kategorie
                    </Label>
                    <Select
                      value={categoryFilter}
                      onValueChange={setCategoryFilter}
                    >
                      <SelectTrigger id="category">
                        <SelectValue placeholder="Kategorie" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Alle Kategorien</SelectItem>
                        <SelectItem value="vehicle">Fahrzeuge</SelectItem>
                        <SelectItem value="tool">Werkzeuge</SelectItem>
                        <SelectItem value="machinery">Maschinen</SelectItem>
                        <SelectItem value="safety">Sicherheit</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label htmlFor="status" className="sr-only">
                      Status
                    </Label>
                    <Select
                      value={statusFilter}
                      onValueChange={setStatusFilter}
                    >
                      <SelectTrigger id="status">
                        <SelectValue placeholder="Status" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Alle Status</SelectItem>
                        <SelectItem value="available">Verfügbar</SelectItem>
                        <SelectItem value="in-use">Im Einsatz</SelectItem>
                        <SelectItem value="maintenance">Wartung</SelectItem>
                        <SelectItem value="broken">Defekt</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Equipment List */}
            <div className="flex justify-between items-center">
              <h2 className="text-xl font-semibold">
                Ausrüstung ({filteredEquipment.length})
              </h2>
              <Button onClick={handleAddEquipment}>
                <Plus className="h-4 w-4 mr-2" />
                Ausrüstung hinzufügen
              </Button>
            </div>

            <Card>
              <CardContent className="pt-6">
                <div className="space-y-4">
                  {filteredEquipment.map((item) => (
                    <div key={item.id} className="border rounded-lg p-6">
                      <div className="flex items-start justify-between">
                        <div className="flex items-start space-x-4 flex-1">
                          <div className="w-12 h-12 bg-gradient-to-br from-orange-500 to-red-600 rounded-lg flex items-center justify-center text-white">
                            {getCategoryIcon(item.category)}
                          </div>
                          <div className="flex-1">
                            <div className="flex items-center space-x-3 mb-2">
                              <h3 className="text-lg font-semibold">
                                {item.name}
                              </h3>
                              <Badge className={getStatusColor(item.status)}>
                                {getStatusText(item.status)}
                              </Badge>
                            </div>
                            <p className="text-sm text-muted-foreground mb-2">
                              {item.type} • {item.category}
                            </p>

                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm mb-3">
                              <div className="flex items-center space-x-2">
                                <MapPin className="h-4 w-4 text-gray-400" />
                                <span>{item.location}</span>
                              </div>
                              <div className="flex items-center space-x-2">
                                <Target className="h-4 w-4 text-gray-400" />
                                <span>€{item.value.toLocaleString()}</span>
                              </div>
                              <div className="flex items-center space-x-2">
                                <Clock className="h-4 w-4 text-gray-400" />
                                <span>Wartung: {item.nextMaintenance}</span>
                              </div>
                              <div className="flex items-center space-x-2">
                                <Activity
                                  className={`h-4 w-4 ${getConditionColor(
                                    item.condition
                                  )}`}
                                />
                                <span
                                  className={getConditionColor(item.condition)}
                                >
                                  {item.condition}
                                </span>
                              </div>
                            </div>

                            {item.utilizationRate && (
                              <div className="mb-2">
                                <div className="flex items-center justify-between text-sm mb-1">
                                  <span className="text-muted-foreground">
                                    Auslastung
                                  </span>
                                  <span className="font-medium">
                                    {item.utilizationRate}%
                                  </span>
                                </div>
                                <Progress
                                  value={item.utilizationRate}
                                  className="h-2"
                                />
                              </div>
                            )}

                            {item.currentProject && (
                              <p className="text-sm text-blue-600 dark:text-blue-400">
                                Aktuelles Projekt: {item.currentProject}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex space-x-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleEditEquipment(item)}
                          >
                            <Edit className="h-4 w-4 mr-2" />
                            Bearbeiten
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Analytics Tab */}
          <TabsContent value="analytics" className="space-y-6">
            <ResourceAnalytics equipment={equipment} />
          </TabsContent>

          {/* Maintenance Tab */}
          <TabsContent value="maintenance" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Wartungsübersicht</CardTitle>
                <CardDescription>
                  Geplante und überfällige Wartungen
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {equipment
                    .filter((eq) => eq.nextMaintenance)
                    .sort(
                      (a, b) =>
                        new Date(a.nextMaintenance).getTime() -
                        new Date(b.nextMaintenance).getTime()
                    )
                    .map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between p-4 border rounded-lg"
                      >
                        <div className="flex items-center space-x-4">
                          <div className="w-10 h-10 bg-gradient-to-br from-orange-500 to-red-600 rounded-lg flex items-center justify-center text-white">
                            {getCategoryIcon(item.category)}
                          </div>
                          <div>
                            <h4 className="font-medium">{item.name}</h4>
                            <p className="text-sm text-muted-foreground">
                              {item.type}
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-medium">Nächste Wartung</p>
                          <p className="text-sm text-muted-foreground">
                            {item.nextMaintenance}
                          </p>
                        </div>
                      </div>
                    ))}
                </div>
                <Button
                  className="w-full mt-4"
                  variant="outline"
                  onClick={handleOpenMaintenanceSchedule}
                >
                  <Wrench className="h-4 w-4 mr-2" />
                  Wartungsplan öffnen
                </Button>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Dialogs */}
        <EquipmentProfileDialog
          open={isEquipmentDialogOpen}
          onOpenChange={setIsEquipmentDialogOpen}
          equipment={selectedEquipment}
          onSuccess={handleEquipmentSuccess}
        />

        <MaintenanceScheduleDialog
          open={isMaintenanceDialogOpen}
          onOpenChange={setIsMaintenanceDialogOpen}
          equipmentList={equipment.map((eq) => ({
            id: eq.id,
            name: eq.name,
            category: eq.type,
            nextMaintenanceDate: eq.nextMaintenance,
          }))}
        />
      </div>
    </LayoutWithSidebar>
  );
};

export default Resources;
