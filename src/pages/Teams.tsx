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
import {
  EmployeeProfileDialog,
} from "@/components/teams/EmployeeProfileDialog";
import { SkillMatrixDialog } from "@/components/teams/SkillMatrixDialog";
import {
  EquipmentProfileDialog,
} from "@/components/resources/EquipmentProfileDialog";
import { MaintenanceScheduleDialog } from "@/components/resources/MaintenanceScheduleDialog";
import {
  TeamDashboardSkeleton,
  EmployeeListSkeleton,
  EquipmentListSkeleton,
  AvailabilityOverviewSkeleton,
  StatsCardSkeleton,
} from "@/components/teams/TeamSkeletons";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "react-router-dom";
import {
  Building,
  Users,
  Plus,
  Edit,
  Search,
  Calendar,
  Clock,
  MapPin,
  Phone,
  Mail,
  User,
  Award,
  Target,
  CheckCircle,
  AlertTriangle,
  Briefcase,
  Wrench,
  Truck,
  HardHat,
  Hammer,
  Construction,
  Package,
  BarChart3,
  CalendarDays,
  UserCheck,
  Activity,
} from "lucide-react";
import { LayoutWithSidebar } from "@/components/LayoutWithSidebar";
import {
  getAvailabilityColor,
  getEquipmentIcon,
  getTeamStatusText,
} from "@/components/team/teamPageHelpers";
import { useTeamsPageState } from "@/components/team/useTeamsPageState";
import { PageHeaderCard, PageKpiGrid } from "@/components/ui/page-patterns";

const Teams = () => {
  const {
    activeTab,
    setActiveTab,
    searchTerm,
    setSearchTerm,
    departmentFilter,
    setDepartmentFilter,
    availabilityFilter,
    setAvailabilityFilter,
    equipmentCategoryFilter,
    setEquipmentCategoryFilter,
    equipmentStatusFilter,
    setEquipmentStatusFilter,
    isLoading,
    employees,
    allEquipment,
    filteredEmployees,
    filteredEquipment,
    departments,
    isEmployeeDialogOpen,
    setIsEmployeeDialogOpen,
    selectedEmployee,
    isSkillMatrixOpen,
    setIsSkillMatrixOpen,
    isEquipmentDialogOpen,
    setIsEquipmentDialogOpen,
    selectedEquipment,
    isMaintenanceDialogOpen,
    setIsMaintenanceDialogOpen,
    employeesForSkillMatrix,
    availableEmployees,
    busyEmployees,
    availableEquipment,
    equipmentInUse,
    handleAddEmployee,
    handleEditEmployee,
    handleEmployeeSuccess,
    handleOpenSkillMatrix,
    handleAddEquipment,
    handleEditEquipment,
    handleEquipmentSuccess,
    handleOpenMaintenanceSchedule,
  } = useTeamsPageState();

  // Show loading skeleton while data is being fetched
  if (isLoading) {
    return <TeamDashboardSkeleton />;
  }

  return (
    <LayoutWithSidebar
      breadcrumbItems={[
        { label: "Home", href: "/dashboard" },
        { label: "Teams" },
      ]}
      pageTitle="Teams"
    >
      <div className="mx-auto min-h-screen w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <PageHeaderCard
          className="mb-8"
          eyebrow="Ressourcen & Team"
          title="Teams"
          description="Mitarbeiterplanung, Geraeteverwaltung und Verfuegbarkeitskalender in einer gemeinsamen Einsatzuebersicht."
          actions={
            <>
              <Button onClick={handleOpenSkillMatrix} variant="outline" size="lg">
                <Award className="h-5 w-5 mr-2" />
                Skill Matrix
              </Button>
              <Button onClick={handleAddEmployee} size="lg">
                <Plus className="h-5 w-5 mr-2" />
                Mitarbeiter hinzufuegen
              </Button>
            </>
          }
        />

        {/* Stats Cards */}
        <PageKpiGrid className="mb-8">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Mitarbeiter</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{employees.length}</div>
              <p className="text-xs text-muted-foreground">
                {availableEmployees} verfügbar
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Beschäftigt</CardTitle>
              <Briefcase className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{busyEmployees}</div>
              <p className="text-xs text-muted-foreground">
                aktive Zuweisungen
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Ausrüstung</CardTitle>
              <Construction className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{allEquipment.length}</div>
              <p className="text-xs text-muted-foreground">
                {availableEquipment} verfügbar
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Im Einsatz</CardTitle>
              <Target className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{equipmentInUse}</div>
              <p className="text-xs text-muted-foreground">Geräte aktiv</p>
            </CardContent>
          </Card>
        </PageKpiGrid>

        {/* Main Content */}
        <Tabs
          value={activeTab}
          onValueChange={setActiveTab}
          className="space-y-6"
        >
          <TabsList className="grid h-auto w-full grid-cols-2 gap-2 rounded-lg bg-muted/50 p-2 md:grid-cols-3 xl:grid-cols-5">
            <TabsTrigger
              value="employees"
              className="rounded-md px-4 py-3 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:shadow-sm"
            >
              Mitarbeiter
            </TabsTrigger>
            <TabsTrigger
              value="equipment"
              className="rounded-md px-4 py-3 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:shadow-sm"
            >
              Ausrüstung
            </TabsTrigger>
            <TabsTrigger
              value="schedule"
              className="rounded-md px-4 py-3 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:shadow-sm"
            >
              Einsatzplanung
            </TabsTrigger>
            <TabsTrigger
              value="availability"
              className="rounded-md px-4 py-3 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:shadow-sm"
            >
              Verfügbarkeit
            </TabsTrigger>
            <TabsTrigger
              value="analytics"
              className="rounded-md px-4 py-3 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:shadow-sm"
            >
              Analytics
            </TabsTrigger>
          </TabsList>

          <TabsContent value="employees" className="space-y-6">
            {/* Search and Filters */}
            <Card>
              <CardContent className="pt-6">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
                  <div className="md:col-span-2">
                    <Label htmlFor="search" className="sr-only">
                      Suchen
                    </Label>
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 transform text-gray-400" />
                      <Input
                        id="search"
                        placeholder="Mitarbeiter durchsuchen..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-10"
                      />
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="department-filter" className="sr-only">
                      Abteilung
                    </Label>
                    <Select
                      value={departmentFilter}
                      onValueChange={setDepartmentFilter}
                    >
                      <SelectTrigger id="department-filter">
                        <SelectValue placeholder="Alle Abteilungen" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Alle Abteilungen</SelectItem>
                        {departments.map((dept) => (
                          <SelectItem key={dept} value={dept}>
                            {dept}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label htmlFor="availability-filter" className="sr-only">
                      Verfügbarkeit
                    </Label>
                    <Select
                      value={availabilityFilter}
                      onValueChange={setAvailabilityFilter}
                    >
                      <SelectTrigger id="availability-filter">
                        <SelectValue placeholder="Alle Status" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Alle Status</SelectItem>
                        <SelectItem value="available">Verfügbar</SelectItem>
                        <SelectItem value="busy">Beschäftigt</SelectItem>
                        <SelectItem value="vacation">Urlaub</SelectItem>
                        <SelectItem value="sick">Krank</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Mitarbeiter ({filteredEmployees.length})</CardTitle>
                <CardDescription>
                  Übersicht aller Teammitglieder mit aktueller Verfügbarkeit
                </CardDescription>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <EmployeeListSkeleton count={3} />
                ) : filteredEmployees.length === 0 ? (
                  <div className="text-center py-12">
                    <User className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                    <h3 className="text-lg font-semibold mb-2">
                      Keine Mitarbeiter gefunden
                    </h3>
                    <p className="text-sm text-muted-foreground mb-4">
                      {searchTerm ||
                      departmentFilter !== "all" ||
                      availabilityFilter !== "all"
                        ? "Keine Mitarbeiter entsprechen den aktuellen Filterkriterien."
                        : "Fügen Sie Ihren ersten Mitarbeiter hinzu, um loszulegen."}
                    </p>
                    {!searchTerm &&
                      departmentFilter === "all" &&
                      availabilityFilter === "all" && (
                        <Button onClick={handleAddEmployee}>
                          <Plus className="h-4 w-4 mr-2" />
                          Mitarbeiter hinzufügen
                        </Button>
                      )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredEmployees.map((employee) => (
                      <div key={employee.id} className="border rounded-lg p-6">
                        <div className="flex items-start justify-between mb-4">
                          <div className="flex items-start space-x-4">
                            <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg flex items-center justify-center">
                              <User className="h-6 w-6 text-white" />
                            </div>
                            <div>
                              <div className="flex items-center space-x-3 mb-2">
                                <h3 className="text-lg font-semibold">
                                  {employee.name}
                                </h3>
                                <Badge
                                  className={getAvailabilityColor(
                                    employee.availability
                                  )}
                                >
                                  {getTeamStatusText(employee.availability)}
                                </Badge>
                              </div>
                              <p className="text-sm text-muted-foreground mb-2">
                                {employee.role} • {employee.department}
                              </p>

                              <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm mb-3">
                                <div className="flex items-center space-x-2">
                                  <Phone className="h-4 w-4 text-gray-400" />
                                  <span>{employee.phone}</span>
                                </div>
                                <div className="flex items-center space-x-2">
                                  <Clock className="h-4 w-4 text-gray-400" />
                                  <span>
                                    {employee.workingHours.start} -{" "}
                                    {employee.workingHours.end}
                                  </span>
                                </div>
                                <div className="flex items-center space-x-2">
                                  <Target className="h-4 w-4 text-gray-400" />
                                  <span>€{employee.hourlyRate}/h</span>
                                </div>
                              </div>

                              <div className="flex flex-wrap gap-2">
                                {employee.skills.map((skill, index) => (
                                  <Badge key={index} variant="secondary">
                                    {skill.name}
                                  </Badge>
                                ))}
                              </div>
                            </div>
                          </div>

                          <div className="flex space-x-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleEditEmployee(employee)}
                            >
                              <Edit className="h-4 w-4 mr-2" />
                              Bearbeiten
                            </Button>
                            <Button variant="outline" size="sm">
                              <Calendar className="h-4 w-4 mr-2" />
                              Planen
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="equipment" className="space-y-6">
            {/* Equipment Search and Filters */}
            <Card>
              <CardContent className="pt-6">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
                  <div className="md:col-span-2">
                    <Label htmlFor="equipment-search" className="sr-only">
                      Suchen
                    </Label>
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 transform text-gray-400" />
                      <Input
                        id="equipment-search"
                        placeholder="Ausrüstung durchsuchen..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-10"
                      />
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="category-filter" className="sr-only">
                      Kategorie
                    </Label>
                    <Select
                      value={equipmentCategoryFilter}
                      onValueChange={setEquipmentCategoryFilter}
                    >
                      <SelectTrigger id="category-filter">
                        <SelectValue placeholder="Alle Kategorien" />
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
                    <Label htmlFor="status-filter" className="sr-only">
                      Status
                    </Label>
                    <Select
                      value={equipmentStatusFilter}
                      onValueChange={setEquipmentStatusFilter}
                    >
                      <SelectTrigger id="status-filter">
                        <SelectValue placeholder="Alle Status" />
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

            {/* Equipment Action Buttons */}
            <div className="flex gap-2">
              <Button onClick={handleAddEquipment}>
                <Plus className="h-4 w-4 mr-2" />
                Ausrüstung hinzufügen
              </Button>
              <Button onClick={handleOpenMaintenanceSchedule} variant="outline">
                <Wrench className="h-4 w-4 mr-2" />
                Wartungsplanung
              </Button>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>
                  Ausrüstung & Geräte ({filteredEquipment.length})
                </CardTitle>
                <CardDescription>
                  Verwaltung aller Baugeräte, Fahrzeuge und Werkzeuge
                </CardDescription>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <EquipmentListSkeleton count={3} />
                ) : filteredEquipment.length === 0 ? (
                  <div className="text-center py-12">
                    <Package className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                    <h3 className="text-lg font-semibold mb-2">
                      Keine Ausrüstung gefunden
                    </h3>
                    <p className="text-sm text-muted-foreground mb-4">
                      {searchTerm ||
                      equipmentCategoryFilter !== "all" ||
                      equipmentStatusFilter !== "all"
                        ? "Keine Ausrüstung entspricht den aktuellen Filterkriterien."
                        : "Fügen Sie Ihre erste Ausrüstung hinzu, um loszulegen."}
                    </p>
                    {!searchTerm &&
                      equipmentCategoryFilter === "all" &&
                      equipmentStatusFilter === "all" && (
                        <Button onClick={handleAddEquipment}>
                          <Plus className="h-4 w-4 mr-2" />
                          Ausrüstung hinzufügen
                        </Button>
                      )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredEquipment.map((item) => (
                      <div key={item.id} className="border rounded-lg p-6">
                        <div className="flex items-start justify-between">
                          <div className="flex items-start space-x-4">
                            <div className="w-12 h-12 bg-gradient-to-br from-orange-500 to-red-600 rounded-lg flex items-center justify-center text-white">
                              {getEquipmentIcon(item.category)}
                            </div>
                            <div>
                              <div className="flex items-center space-x-3 mb-2">
                                <h3 className="text-lg font-semibold">
                                  {item.name}
                                </h3>
                                <Badge
                                  className={getAvailabilityColor(item.status)}
                                >
                                  {getTeamStatusText(item.status)}
                                </Badge>
                              </div>
                              <p className="text-sm text-muted-foreground mb-2">
                                {item.type} • {item.category}
                              </p>

                              <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm mb-3">
                                <div className="flex items-center space-x-2">
                                  <MapPin className="h-4 w-4 text-gray-400" />
                                  <span>{item.location}</span>
                                </div>
                                <div className="flex items-center space-x-2">
                                  <Target className="h-4 w-4 text-gray-400" />
                                  <span>
                                    €{(item.currentValue || 0).toLocaleString()}
                                  </span>
                                </div>
                                <div className="flex items-center space-x-2">
                                  <Wrench className="h-4 w-4 text-gray-400" />
                                  <span>
                                    Wartung:{" "}
                                    {item.nextMaintenanceDate?.toLocaleDateString() ||
                                      "N/A"}
                                  </span>
                                </div>
                              </div>

                              {item.assignedTo && (
                                <div className="flex items-center space-x-2 text-sm">
                                  <UserCheck className="h-4 w-4 text-blue-600" />
                                  <span>
                                    Zugeteilt an:{" "}
                                    {
                                      employees.find(
                                        (e) => e.id === item.assignedTo
                                      )?.name
                                    }
                                  </span>
                                  {item.currentProject && (
                                    <span>
                                      • Projekt: {item.currentProject}
                                    </span>
                                  )}
                                </div>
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
                            <Button variant="outline" size="sm">
                              <Calendar className="h-4 w-4 mr-2" />
                              Zuteilen
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="schedule" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <CalendarDays className="h-5 w-5 text-blue-600" />
                  <span>Einsatzplanung</span>
                </CardTitle>
                <CardDescription>
                  Wochenübersicht der Mitarbeiter- und Geräteeinsätze
                </CardDescription>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-8 gap-4">
                      {Array.from({ length: 24 }, (_, i) => (
                        <Skeleton key={i} className="h-8 w-full" />
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {/* Current Week Schedule */}
                    <div className="grid grid-cols-8 gap-4 text-sm">
                      <div className="font-medium">Team</div>
                      <div className="font-medium text-center">Mo</div>
                      <div className="font-medium text-center">Di</div>
                      <div className="font-medium text-center">Mi</div>
                      <div className="font-medium text-center">Do</div>
                      <div className="font-medium text-center">Fr</div>
                      <div className="font-medium text-center">Sa</div>
                      <div className="font-medium text-center">So</div>

                      {employees
                        .filter((e) => e.availability === "busy")
                        .map((employee) => (
                          <React.Fragment key={employee.id}>
                            <div className="flex items-center space-x-2">
                              <User className="h-4 w-4" />
                              <span className="font-medium">
                                {employee.name}
                              </span>
                            </div>
                            {Array.from({ length: 7 }, (_, i) => (
                              <div key={i} className="text-center">
                                {employee.currentProject && (
                                  <div className="bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 px-2 py-1 rounded text-xs">
                                    {employee.currentProject}
                                  </div>
                                )}
                              </div>
                            ))}
                          </React.Fragment>
                        ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="availability" className="space-y-6">
            {isLoading ? (
              <AvailabilityOverviewSkeleton />
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Mitarbeiter Verfügbarkeit</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {employees.map((employee) => (
                        <div
                          key={employee.id}
                          className="flex items-center justify-between p-3 border rounded-lg"
                        >
                          <div className="flex items-center space-x-3">
                            <User className="h-5 w-5" />
                            <div>
                              <p className="font-medium">{employee.name}</p>
                              <p className="text-sm text-muted-foreground">
                                {employee.role}
                              </p>
                            </div>
                          </div>
                          <Badge
                            className={getAvailabilityColor(
                              employee.availability
                            )}
                          >
                            {getTeamStatusText(employee.availability)}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Ausrüstung Status</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {allEquipment.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between p-3 border rounded-lg"
                        >
                          <div className="flex items-center space-x-3">
                            {getEquipmentIcon(item.category)}
                            <div>
                              <p className="font-medium">{item.name}</p>
                              <p className="text-sm text-muted-foreground">
                                {item.type}
                              </p>
                            </div>
                          </div>
                          <Badge className={getAvailabilityColor(item.status)}>
                            {getTeamStatusText(item.status)}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}
          </TabsContent>

          <TabsContent value="analytics" className="space-y-6">
            {/* KPI Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  label: "Auslastung",
                  value: employees.length > 0 ? `${Math.round((busyEmployees / employees.length) * 100)}%` : "—",
                  sub: `${busyEmployees} von ${employees.length} aktiv`,
                  gradient: "from-blue-500 to-blue-700",
                  icon: <Activity className="h-5 w-5 text-white" />,
                  progress: employees.length > 0 ? (busyEmployees / employees.length) * 100 : 0,
                },
                {
                  label: "Ø Stundensatz",
                  value: employees.length > 0 ? `€${Math.round(employees.reduce((s, e) => s + e.hourlyRate, 0) / employees.length)}/h` : "—",
                  sub: "pro Mitarbeiter",
                  gradient: "from-emerald-500 to-emerald-700",
                  icon: <BarChart3 className="h-5 w-5 text-white" />,
                  progress: 70,
                },
                {
                  label: "Ausrüstungswert",
                  value: `€${Math.round(allEquipment.reduce((s, e) => s + (e.currentValue || 0), 0) / 1000)}k`,
                  sub: `${allEquipment.length} Geräte insgesamt`,
                  gradient: "from-orange-500 to-orange-700",
                  icon: <Target className="h-5 w-5 text-white" />,
                  progress: 85,
                },
                {
                  label: "Geräte verfügbar",
                  value: allEquipment.length > 0 ? `${Math.round((availableEquipment / allEquipment.length) * 100)}%` : "—",
                  sub: `${availableEquipment} von ${allEquipment.length}`,
                  gradient: "from-purple-500 to-purple-700",
                  icon: <CheckCircle className="h-5 w-5 text-white" />,
                  progress: allEquipment.length > 0 ? (availableEquipment / allEquipment.length) * 100 : 0,
                },
              ].map((kpi) => (
                <div key={kpi.label} className="rounded-2xl border bg-card p-5 shadow-sm hover:shadow-md transition-shadow">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-sm font-medium text-muted-foreground">{kpi.label}</span>
                    <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${kpi.gradient} flex items-center justify-center shadow`}>
                      {kpi.icon}
                    </div>
                  </div>
                  <div className="text-2xl font-bold mb-1">{kpi.value}</div>
                  <p className="text-xs text-muted-foreground mb-2">{kpi.sub}</p>
                  <Progress value={kpi.progress} className="h-1.5" />
                </div>
              ))}
            </div>

            {/* Charts Row */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Employee Workload Chart */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Mitarbeiter-Auslastung</CardTitle>
                  <CardDescription>Verfügbarkeit nach Mitarbeiter</CardDescription>
                </CardHeader>
                <CardContent>
                  {employees.length === 0 ? (
                    <div className="text-center py-10 text-muted-foreground text-sm">Keine Mitarbeiterdaten</div>
                  ) : (
                    <div className="space-y-3">
                      {employees.slice(0, 8).map((emp) => {
                        const pct = emp.availability === "busy" ? 85 : emp.availability === "vacation" ? 0 : emp.availability === "sick" ? 0 : 100;
                        const color = emp.availability === "busy" ? "bg-blue-500" : emp.availability === "vacation" ? "bg-sky-400" : emp.availability === "sick" ? "bg-amber-400" : "bg-emerald-500";
                        return (
                          <div key={emp.id} className="flex items-center gap-3">
                            <div className="w-24 text-xs text-muted-foreground truncate">{emp.name.split(" ")[0]}</div>
                            <div className="flex-1 bg-muted rounded-full h-2.5 overflow-hidden">
                              <div className={`h-full rounded-full ${color} transition-all`} style={{ width: `${pct}%` }} />
                            </div>
                            <div className="w-8 text-right text-xs font-medium">{pct}%</div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Department Distribution */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Abteilungsverteilung</CardTitle>
                  <CardDescription>Mitarbeiter pro Abteilung</CardDescription>
                </CardHeader>
                <CardContent>
                  {employees.length === 0 ? (
                    <div className="text-center py-10 text-muted-foreground text-sm">Keine Daten</div>
                  ) : (
                    <div className="space-y-3">
                      {Array.from(
                        employees.reduce((map, emp) => {
                          map.set(emp.department, (map.get(emp.department) || 0) + 1);
                          return map;
                        }, new Map<string, number>())
                      ).sort((a, b) => b[1] - a[1]).map(([dept, count], i) => {
                        const colors = ["bg-blue-500", "bg-emerald-500", "bg-purple-500", "bg-orange-500", "bg-pink-500", "bg-teal-500"];
                        const pct = Math.round((count / employees.length) * 100);
                        return (
                          <div key={dept} className="flex items-center gap-3">
                            <div className={`w-2.5 h-2.5 rounded-full ${colors[i % colors.length]}`} />
                            <div className="flex-1 text-xs font-medium truncate">{dept}</div>
                            <div className="flex-1 bg-muted rounded-full h-2 overflow-hidden">
                              <div className={`h-full rounded-full ${colors[i % colors.length]} transition-all`} style={{ width: `${pct}%` }} />
                            </div>
                            <span className="text-xs text-muted-foreground w-12 text-right">{count} ({pct}%)</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Equipment Status Chart */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Ausrüstungsstatus</CardTitle>
                <CardDescription>Alle Geräte nach Verfügbarkeitsstatus</CardDescription>
              </CardHeader>
              <CardContent>
                {allEquipment.length === 0 ? (
                  <div className="text-center py-10 text-muted-foreground text-sm">Keine Ausrüstungsdaten</div>
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {[
                      { label: "Verfügbar", status: "available", color: "text-emerald-600", bg: "bg-emerald-50 dark:bg-emerald-950 border-emerald-200" },
                      { label: "Im Einsatz", status: "in-use", color: "text-blue-600", bg: "bg-blue-50 dark:bg-blue-950 border-blue-200" },
                      { label: "Wartung", status: "maintenance", color: "text-amber-600", bg: "bg-amber-50 dark:bg-amber-950 border-amber-200" },
                      { label: "Defekt", status: "broken", color: "text-red-600", bg: "bg-red-50 dark:bg-red-950 border-red-200" },
                    ].map((s) => {
                      const count = allEquipment.filter((e) => e.status === s.status).length;
                      return (
                        <div key={s.status} className={`rounded-xl border p-4 ${s.bg}`}>
                          <div className={`text-3xl font-bold ${s.color} mb-1`}>{count}</div>
                          <div className="text-sm font-medium text-muted-foreground">{s.label}</div>
                          <div className="text-xs text-muted-foreground mt-1">
                            {allEquipment.length > 0 ? Math.round((count / allEquipment.length) * 100) : 0}%
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Employee Profile Dialog */}
        <EmployeeProfileDialog
          open={isEmployeeDialogOpen}
          onOpenChange={setIsEmployeeDialogOpen}
          employee={selectedEmployee}
          onSuccess={handleEmployeeSuccess}
        />

        {/* Skill Matrix Dialog */}
        <SkillMatrixDialog
          open={isSkillMatrixOpen}
          onOpenChange={setIsSkillMatrixOpen}
          employees={employeesForSkillMatrix}
        />

        {/* Equipment Profile Dialog */}
        <EquipmentProfileDialog
          open={isEquipmentDialogOpen}
          onOpenChange={setIsEquipmentDialogOpen}
          equipment={selectedEquipment}
          onSuccess={handleEquipmentSuccess}
        />

        {/* Maintenance Schedule Dialog */}
        <MaintenanceScheduleDialog
          open={isMaintenanceDialogOpen}
          onOpenChange={setIsMaintenanceDialogOpen}
          equipmentList={allEquipment.map((eq) => ({
            id: eq.id,
            name: eq.name,
            category: eq.type,
            nextMaintenanceDate: eq.nextMaintenanceDate?.toISOString() || "",
          }))}
        />
      </div>
    </LayoutWithSidebar>
  );
};

export default Teams;
