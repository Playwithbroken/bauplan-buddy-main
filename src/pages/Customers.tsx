import AdvancedFilterDialog from "@/components/AdvancedFilterDialog";
import React from "react";
import { Button } from "@/components/ui/button";
import { CustomersPageSkeleton } from "@/components/skeletons/CustomersSkeletons";
import { usePageLoading } from "@/hooks/usePageLoading";
import {
  EmptyCustomers,
  EmptySearchResults,
} from "@/components/empty-states/PageEmptyStates";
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
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  MultiWindowDialog,
  Dialog,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import { DialogFrame } from "@/components/ui/dialog-frame";
import { Progress } from "@/components/ui/progress";
import { Link } from "react-router-dom";
import { LayoutWithSidebar } from "@/components/LayoutWithSidebar";
import {
  getCustomerStatusColor,
  getCustomerStatusText,
  getCustomerTypeText,
} from "@/components/customer/customerPageData";
import { useCustomersPageState } from "@/components/customer/useCustomersPageState";
import {
  Users,
  Plus,
  Mail,
  Phone,
  Edit,
  Trash2,
  Building,
  Calculator,
  Euro,
  Calendar,
  User,
  MapPin,
  Search,
  Filter,
  FileText,
  MessageSquare,
  Star,
  AlertCircle,
  CheckCircle,
  Clock,
  CreditCard,
  Receipt,
  Activity,
  TrendingUp,
  BarChart3,
  PieChart,
  Eye,
  Download,
  Settings,
  Target,
  Zap,
  History,
  Bookmark,
  Award,
  Handshake,
  Briefcase,
} from "lucide-react";
import {
  PageFilterBar,
  PageHeaderCard,
  PageKpiGrid,
} from "@/components/ui/page-patterns";

const Customers = () => {
  const { loading } = usePageLoading({ delay: 600 });
  const {
    activeTab,
    setActiveTab,
    searchTerm,
    setSearchTerm,
    showFilterDialog,
    setShowFilterDialog,
    customers,
    filteredCustomers,
    totalCustomers,
    activeCustomers,
    totalRevenue,
    avgRevenue,
  } = useCustomersPageState();

  if (loading) return <CustomersPageSkeleton />;

  return (
    <LayoutWithSidebar
      breadcrumbItems={[
        { label: "Home", href: "/dashboard" },
        { label: "Kunden" },
      ]}
    >
      <div className="mx-auto min-h-screen w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <PageHeaderCard
          className="mb-6"
          eyebrow="CRM"
          title="Kunden"
          description="Kundenstammdaten, Projektbeziehungen und Umsatzpotenziale in einer zentralen Uebersicht."
          actions={
            <Button className="w-full sm:w-auto">
              <Plus className="mr-2 h-4 w-4" />
              Neuer Kunde
            </Button>
          }
        />

        {/* Stats Cards */}
        <PageKpiGrid className="mb-8">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                Gesamt Kunden
              </CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{totalCustomers}</div>
              <p className="text-xs text-muted-foreground">
                {activeCustomers} aktiv
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                Gesamtumsatz
              </CardTitle>
              <Euro className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                €{totalRevenue.toLocaleString()}
              </div>
              <p className="text-xs text-muted-foreground">
                €{avgRevenue.toLocaleString()} Durchschnitt
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                Aktive Projekte
              </CardTitle>
              <Building className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {customers.reduce(
                  (sum, c) =>
                    sum +
                    c.projects.filter((p) => p.status === "active").length,
                  0
                )}
              </div>
              <p className="text-xs text-muted-foreground">Laufende Projekte</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                Offene Angebote
              </CardTitle>
              <FileText className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {customers.reduce(
                  (sum, c) =>
                    sum +
                    c.quotes.filter(
                      (q) => q.status === "sent" || q.status === "pending"
                    ).length,
                  0
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Warten auf Antwort
              </p>
            </CardContent>
          </Card>
        </PageKpiGrid>

        {/* Main Content */}
        <Tabs
          value={activeTab}
          onValueChange={setActiveTab}
          className="space-y-6"
        >
          <TabsList className="grid h-auto w-full grid-cols-2 gap-2 rounded-lg bg-muted/50 p-2 md:grid-cols-3 xl:grid-cols-6">
            <TabsTrigger
              value="overview"
              className="rounded-md px-4 py-3 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:shadow-sm"
            >
              Übersicht
            </TabsTrigger>
            <TabsTrigger
              value="customers"
              className="rounded-md px-4 py-3 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:shadow-sm"
            >
              Kunden
            </TabsTrigger>
            <TabsTrigger
              value="timeline"
              className="rounded-md px-4 py-3 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:shadow-sm"
            >
              Timeline
            </TabsTrigger>
            <TabsTrigger
              value="analytics"
              className="rounded-md px-4 py-3 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:shadow-sm"
            >
              Analytics
            </TabsTrigger>
            <TabsTrigger
              value="communication"
              className="rounded-md px-4 py-3 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:shadow-sm"
            >
              Kommunikation
            </TabsTrigger>
            <TabsTrigger
              value="create"
              className="rounded-md px-4 py-3 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:shadow-sm"
            >
              Neuer Kunde
            </TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
            {/* Search and Filter */}
            <Card>
              <CardHeader>
                <CardDescription>
                  Übersicht aller Kunden und Interessenten
                </CardDescription>
              </CardHeader>
              <CardContent>
                <PageFilterBar className="mb-6">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 transform text-gray-400" />
                    <Input
                      placeholder="Kunden durchsuchen..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => setShowFilterDialog(true)}
                    className="md:self-stretch"
                  >
                    <Filter className="h-4 w-4 mr-2" />
                    Filter
                  </Button>
                </PageFilterBar>

                {/* Top Customers */}
                <div className="mb-8">
                  <h3 className="text-lg font-semibold mb-4">Top Kunden</h3>
                  {filteredCustomers.length === 0 ? (
                    <EmptySearchResults />
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {customers
                        .sort((a, b) => b.totalRevenue - a.totalRevenue)
                        .slice(0, 4)
                        .map((customer) => (
                          <Card
                            key={customer.id}
                            className="hover:shadow-lg transition-shadow"
                          >
                            <CardContent className="p-6">
                              <div className="flex items-center justify-between mb-4">
                                <div className="flex items-center space-x-3">
                                  <div
                                    className={`w-12 h-12 rounded-full flex items-center justify-center ${
                                      customer.type === "business"
                                        ? "bg-blue-100 dark:bg-blue-900"
                                        : "bg-green-100 dark:bg-green-900"
                                    }`}
                                  >
                                    <Users className="h-6 w-6 text-blue-600 dark:text-blue-400" />
                                  </div>
                                  <div>
                                    <h4 className="font-semibold">
                                      {customer.name}
                                    </h4>
                                    <p className="text-sm text-muted-foreground">
                                      {customer.contact}
                                    </p>
                                  </div>
                                </div>
                                <Badge
                                  variant={getCustomerStatusColor(customer.status)}
                                >
                                  {getCustomerStatusText(customer.status)}
                                </Badge>
                              </div>
                              <div className="grid grid-cols-2 gap-4 text-sm">
                                <div>
                                  <p className="text-muted-foreground">
                                    Umsatz
                                  </p>
                                  <p className="font-semibold">
                                    €{customer.totalRevenue.toLocaleString()}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-muted-foreground">
                                    Projekte
                                  </p>
                                  <p className="font-semibold">
                                    {customer.totalProjects}
                                  </p>
                                </div>
                              </div>
                            </CardContent>
                          </Card>
                        ))}
                    </div>
                  )}
                </div>

                {/* Recent Activity */}
                <div>
                  <h3 className="text-lg font-semibold mb-4">
                    Letzte Kundenaktivitäten
                  </h3>
                  <div className="space-y-3">
                    {customers
                      .sort(
                        (a, b) =>
                          new Date(b.lastContact).getTime() -
                          new Date(a.lastContact).getTime()
                      )
                      .slice(0, 5)
                      .map((customer) => (
                        <div
                          key={customer.id}
                          className="flex items-center space-x-4 p-4 border rounded-lg"
                        >
                          <div
                            className={`w-10 h-10 rounded-full flex items-center justify-center ${
                              customer.type === "business"
                                ? "bg-blue-100 dark:bg-blue-900"
                                : "bg-green-100 dark:bg-green-900"
                            }`}
                          >
                            <Users className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                          </div>
                          <div className="flex-1">
                            <p className="font-medium">{customer.name}</p>
                            <p className="text-sm text-muted-foreground">
                              Letzter Kontakt: {customer.lastContact} •{" "}
                              {customer.communication[0]?.subject}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-bold">
                              €{customer.totalRevenue.toLocaleString()}
                            </p>
                            <Badge variant={getCustomerStatusColor(customer.status)}>
                              {getCustomerStatusText(customer.status)}
                            </Badge>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="customers" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Alle Kunden</CardTitle>
                <CardDescription>
                  Detaillierte Kundenübersicht mit Projekten und Kommunikation
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-6">
                  {filteredCustomers.map((customer) => (
                    <Card
                      key={customer.id}
                      className="hover:shadow-lg transition-shadow"
                    >
                      <CardContent className="p-6">
                        <div className="flex items-start justify-between mb-6">
                          <div className="flex items-start space-x-4">
                            <div
                              className={`w-16 h-16 rounded-lg flex items-center justify-center ${
                                customer.type === "business"
                                  ? "bg-blue-100 dark:bg-blue-900"
                                  : "bg-green-100 dark:bg-green-900"
                              }`}
                            >
                              <Users className="h-8 w-8 text-blue-600 dark:text-blue-400" />
                            </div>
                            <div className="flex-1">
                              <div className="flex items-center space-x-3 mb-2">
                                <h3 className="text-xl font-semibold">
                                  {customer.name}
                                </h3>
                                <Badge
                                  variant={getCustomerStatusColor(customer.status)}
                                >
                                  {getCustomerStatusText(customer.status)}
                                </Badge>
                                <Badge variant="outline">
                                  {getCustomerTypeText(customer.type)}
                                </Badge>
                              </div>
                              <p className="text-sm text-muted-foreground mb-2">
                                {customer.id} • {customer.contact}
                              </p>
                              <p className="text-sm text-gray-600 dark:text-gray-300 mb-3">
                                {customer.notes}
                              </p>

                              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                                <div className="flex items-center space-x-2">
                                  <Phone className="h-4 w-4 text-gray-400" />
                                  <span>{customer.phone}</span>
                                </div>
                                <div className="flex items-center space-x-2">
                                  <Mail className="h-4 w-4 text-gray-400" />
                                  <span>{customer.email}</span>
                                </div>
                                <div className="flex items-center space-x-2">
                                  <MapPin className="h-4 w-4 text-gray-400" />
                                  <span>{customer.address}</span>
                                </div>
                                <div className="flex items-center space-x-2">
                                  <Calendar className="h-4 w-4 text-gray-400" />
                                  <span>
                                    Letzter Kontakt: {customer.lastContact}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="text-right">
                            <div className="text-2xl font-bold mb-1">
                              €{customer.totalRevenue.toLocaleString()}
                            </div>
                            <p className="text-sm text-muted-foreground mb-3">
                              Gesamtumsatz
                            </p>
                            <div className="space-y-1 text-sm">
                              <div>{customer.totalProjects} Projekte</div>
                              <div>{customer.quotes.length} Angebote</div>
                              <div>{customer.invoices.length} Rechnungen</div>
                            </div>
                          </div>
                        </div>

                        {/* Projects */}
                        {customer.projects.length > 0 && (
                          <div className="mb-6">
                            <h4 className="font-medium mb-3">Projekte</h4>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              {customer.projects.map((project) => (
                                <div
                                  key={project.id}
                                  className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-800 rounded-lg"
                                >
                                  <div>
                                    <p className="font-medium">
                                      {project.name}
                                    </p>
                                    <p className="text-sm text-muted-foreground">
                                      {project.id}
                                    </p>
                                  </div>
                                  <div className="text-right">
                                    <p className="font-semibold">
                                      €{project.revenue.toLocaleString()}
                                    </p>
                                    <Badge
                                      variant={
                                        project.status === "active"
                                          ? "default"
                                          : "secondary"
                                      }
                                    >
                                      {project.status === "active"
                                        ? "Aktiv"
                                        : "Fertig"}
                                    </Badge>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Recent Communication */}
                        <div className="mb-6">
                          <h4 className="font-medium mb-3">
                            Letzte Kommunikation
                          </h4>
                          <div className="space-y-2">
                            {customer.communication
                              .slice(0, 3)
                              .map((comm, index) => (
                                <div
                                  key={index}
                                  className="flex items-center space-x-3 p-3 bg-gray-50 dark:bg-gray-800 rounded-lg"
                                >
                                  <div
                                    className={`w-8 h-8 rounded-full flex items-center justify-center ${
                                      comm.type === "call"
                                        ? "bg-blue-100 dark:bg-blue-900"
                                        : comm.type === "email"
                                        ? "bg-green-100 dark:bg-green-900"
                                        : "bg-purple-100 dark:bg-purple-900"
                                    }`}
                                  >
                                    {comm.type === "call" ? (
                                      <Phone className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                                    ) : comm.type === "email" ? (
                                      <Mail className="h-4 w-4 text-green-600 dark:text-green-400" />
                                    ) : (
                                      <MessageSquare className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                                    )}
                                  </div>
                                  <div className="flex-1">
                                    <p className="text-sm font-medium">
                                      {comm.subject}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                      {comm.notes}
                                    </p>
                                  </div>
                                  <p className="text-xs text-muted-foreground">
                                    {comm.date}
                                  </p>
                                </div>
                              ))}
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center justify-between pt-4 border-t">
                          <div className="text-sm text-muted-foreground">
                            Kunde seit: {customer.lastContact}
                          </div>
                          <div className="flex space-x-2">
                            <Button variant="outline" size="sm">
                              <Mail className="h-4 w-4 mr-2" />
                              E-Mail
                            </Button>
                            <Button variant="outline" size="sm">
                              <Phone className="h-4 w-4 mr-2" />
                              Anrufen
                            </Button>
                            <Button variant="outline" size="sm">
                              <Edit className="h-4 w-4 mr-2" />
                              Bearbeiten
                            </Button>
                            <Button variant="outline" size="sm">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="timeline" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <History className="h-5 w-5 text-blue-600" />
                  <span>Kunden-Timeline</span>
                </CardTitle>
                <CardDescription>
                  Chronologische Übersicht aller Kundeninteraktionen und
                  Projekte
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-6">
                  {customers.map((customer) => (
                    <div key={customer.id} className="border rounded-lg p-6">
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center space-x-3">
                          <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg flex items-center justify-center">
                            <Users className="h-6 w-6 text-white" />
                          </div>
                          <div>
                            <h3 className="text-lg font-semibold">
                              {customer.name}
                            </h3>
                            <p className="text-sm text-muted-foreground">
                              {customer.contact}
                            </p>
                          </div>
                        </div>
                        <Badge variant={getCustomerStatusColor(customer.status)}>
                          {getCustomerStatusText(customer.status)}
                        </Badge>
                      </div>

                      {/* Timeline */}
                      <div className="relative">
                        <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-gray-200 dark:bg-gray-700"></div>

                        {customer.communication
                          .slice(0, 5)
                          .map((comm, index) => (
                            <div
                              key={index}
                              className="relative flex items-start space-x-4 pb-6"
                            >
                              <div
                                className={`w-8 h-8 rounded-full flex items-center justify-center z-10 ${
                                  comm.type === "call"
                                    ? "bg-blue-100 dark:bg-blue-900"
                                    : comm.type === "email"
                                    ? "bg-green-100 dark:bg-green-900"
                                    : "bg-purple-100 dark:bg-purple-900"
                                }`}
                              >
                                {comm.type === "call" ? (
                                  <Phone className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                                ) : comm.type === "email" ? (
                                  <Mail className="h-4 w-4 text-green-600 dark:text-green-400" />
                                ) : (
                                  <MessageSquare className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between">
                                  <h4 className="text-sm font-medium">
                                    {comm.subject}
                                  </h4>
                                  <span className="text-xs text-muted-foreground">
                                    {comm.date}
                                  </span>
                                </div>
                                <p className="text-sm text-muted-foreground">
                                  {comm.notes}
                                </p>
                                <Badge variant="outline" className="mt-1">
                                  {comm.type === "call"
                                    ? "Anruf"
                                    : comm.type === "email"
                                    ? "E-Mail"
                                    : "Meeting"}
                                </Badge>
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="analytics" className="space-y-6">
            {/* KPI Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  label: "Ø Umsatz / Kunde",
                  value: activeCustomers > 0 ? `€${Math.round(totalRevenue / activeCustomers).toLocaleString()}` : "—",
                  sub: "Aktive Kunden",
                  gradient: "from-blue-500 to-blue-700",
                  bg: "bg-blue-50 dark:bg-blue-950",
                  icon: <Euro className="h-5 w-5 text-white" />,
                },
                {
                  label: "Ø Projekte / Kunde",
                  value: `${Math.round((customers.reduce((s, c) => s + c.projects.length, 0) / customers.length) * 10) / 10}`,
                  sub: "Projektrate",
                  gradient: "from-emerald-500 to-emerald-700",
                  bg: "bg-emerald-50 dark:bg-emerald-950",
                  icon: <Building className="h-5 w-5 text-white" />,
                },
                {
                  label: "Conversion Rate",
                  value: `${Math.round((customers.filter(c => c.quotes.some(q => q.status === "accepted")).length / customers.length) * 100)}%`,
                  sub: "Angebote akzeptiert",
                  gradient: "from-purple-500 to-purple-700",
                  bg: "bg-purple-50 dark:bg-purple-950",
                  icon: <TrendingUp className="h-5 w-5 text-white" />,
                },
                {
                  label: "Kontakte / Kunde",
                  value: `${Math.round(customers.reduce((s, c) => s + c.communication.length, 0) / customers.length)}`,
                  sub: "Ø Kommunikationen",
                  gradient: "from-orange-500 to-orange-700",
                  bg: "bg-orange-50 dark:bg-orange-950",
                  icon: <MessageSquare className="h-5 w-5 text-white" />,
                },
              ].map((kpi) => (
                <div key={kpi.label} className={`relative overflow-hidden rounded-2xl border shadow-sm hover:shadow-md transition-shadow ${kpi.bg} p-5`}>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-sm font-medium text-muted-foreground">{kpi.label}</span>
                    <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${kpi.gradient} flex items-center justify-center shadow-md`}>
                      {kpi.icon}
                    </div>
                  </div>
                  <div className="text-3xl font-bold text-foreground mb-1">{kpi.value}</div>
                  <p className="text-xs text-muted-foreground">{kpi.sub}</p>
                </div>
              ))}
            </div>

            {/* Charts Row */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* CRM Pipeline */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Target className="h-4 w-4 text-purple-500" />
                    CRM Pipeline
                  </CardTitle>
                  <CardDescription>Kunden nach Status-Stufe</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {[
                      { label: "Interessent", status: "prospect", color: "bg-amber-400", textColor: "text-amber-700 dark:text-amber-400" },
                      { label: "Aktiv", status: "active", color: "bg-emerald-500", textColor: "text-emerald-700 dark:text-emerald-400" },
                      { label: "Inaktiv", status: "inactive", color: "bg-gray-400", textColor: "text-gray-600 dark:text-gray-400" },
                    ].map((stage) => {
                      const count = customers.filter(c => c.status === stage.status).length;
                      const revenue = customers.filter(c => c.status === stage.status).reduce((s, c) => s + c.totalRevenue, 0);
                      const pct = customers.length > 0 ? Math.round((count / customers.length) * 100) : 0;
                      return (
                        <div key={stage.status} className="flex items-center gap-4">
                          <div className="w-24 text-sm font-medium">{stage.label}</div>
                          <div className="flex-1">
                            <div className="flex justify-between text-xs text-muted-foreground mb-1">
                              <span>{count} Kunden ({pct}%)</span>
                              <span>€{revenue.toLocaleString()}</span>
                            </div>
                            <div className="bg-muted rounded-full h-3 overflow-hidden">
                              <div className={`h-full rounded-full ${stage.color} transition-all`} style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>

              {/* Customer Type Distribution */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <PieChart className="h-4 w-4 text-blue-500" />
                    Kundensegmente
                  </CardTitle>
                  <CardDescription>Privat- vs. Geschäftskunden</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {[
                      { label: "Geschäftskunden", type: "business", color: "bg-blue-500" },
                      { label: "Privatkunden", type: "private", color: "bg-emerald-500" },
                    ].map((seg) => {
                      const count = customers.filter(c => c.type === seg.type).length;
                      const revenue = customers.filter(c => c.type === seg.type).reduce((s, c) => s + c.totalRevenue, 0);
                      const pct = customers.length > 0 ? Math.round((count / customers.length) * 100) : 0;
                      return (
                        <div key={seg.type} className="space-y-1">
                          <div className="flex justify-between text-sm">
                            <span className="font-medium">{seg.label}</span>
                            <span className="text-muted-foreground">{count} Kunden · €{revenue.toLocaleString()}</span>
                          </div>
                          <div className="bg-muted rounded-full h-3 overflow-hidden">
                            <div className={`h-full rounded-full ${seg.color} transition-all`} style={{ width: `${pct}%` }} />
                          </div>
                          <div className="text-xs text-muted-foreground text-right">{pct}% des Kundenstamms</div>
                        </div>
                      );
                    })}
                    <div className="pt-2 border-t">
                      <div className="grid grid-cols-3 gap-2 text-center text-xs text-muted-foreground">
                        <div><div className="text-lg font-bold text-foreground">{customers.length}</div>Gesamt</div>
                        <div><div className="text-lg font-bold text-foreground">{activeCustomers}</div>Aktiv</div>
                        <div><div className="text-lg font-bold text-foreground">€{(totalRevenue / 1000000).toFixed(1)}M</div>Umsatz</div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Top Customers Revenue Ranking */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Award className="h-4 w-4 text-yellow-500" />
                  Top Kunden nach Umsatz
                </CardTitle>
                <CardDescription>Umsatzranking und Projektübersicht</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {customers
                    .sort((a, b) => b.totalRevenue - a.totalRevenue)
                    .slice(0, 5)
                    .map((customer, index) => {
                      const maxRevenue = Math.max(...customers.map(c => c.totalRevenue), 1);
                      const percentage = (customer.totalRevenue / maxRevenue) * 100;
                      const rankColors = ["text-yellow-500", "text-gray-400", "text-amber-600", "text-muted-foreground", "text-muted-foreground"];
                      const barColors = ["bg-blue-500", "bg-emerald-500", "bg-purple-500", "bg-orange-500", "bg-pink-500"];
                      return (
                        <div key={customer.id} className="flex items-center gap-4 p-3 rounded-xl bg-muted/30 hover:bg-muted/60 transition-colors">
                          <span className={`text-xl font-bold w-7 text-center ${rankColors[index]}`}>#{index + 1}</span>
                          <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${customer.type === "business" ? "bg-blue-100 dark:bg-blue-900" : "bg-green-100 dark:bg-green-900"}`}>
                            <Users className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex justify-between items-center mb-1">
                              <span className="font-medium text-sm truncate">{customer.name}</span>
                              <span className="text-sm font-bold ml-2">€{customer.totalRevenue.toLocaleString()}</span>
                            </div>
                            <div className="flex gap-1 mb-1">
                              <Badge variant={getCustomerStatusColor(customer.status)} className="text-xs">{getCustomerStatusText(customer.status)}</Badge>
                              <span className="text-xs text-muted-foreground">{customer.totalProjects} Projekte · {customer.quotes.length} Angebote</span>
                            </div>
                            <div className="bg-muted rounded-full h-1.5 overflow-hidden">
                              <div className={`h-full rounded-full ${barColors[index]} transition-all`} style={{ width: `${percentage}%` }} />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="communication" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <MessageSquare className="h-5 w-5 text-blue-600" />
                  <span>Kommunikationsverlauf</span>
                </CardTitle>
                <CardDescription>
                  Chronologische Übersicht aller Kundeninteraktionen
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {customers
                    .flatMap((customer) =>
                      customer.communication.map((comm) => ({
                        ...comm,
                        customerName: customer.name,
                        customerId: customer.id,
                      }))
                    )
                    .sort(
                      (a, b) =>
                        new Date(b.date).getTime() - new Date(a.date).getTime()
                    )
                    .slice(0, 15)
                    .map((comm, index) => (
                      <div
                        key={index}
                        className="flex items-start space-x-4 p-4 border rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                      >
                        <div
                          className={`w-10 h-10 rounded-full flex items-center justify-center ${
                            comm.type === "call"
                              ? "bg-blue-100 dark:bg-blue-900"
                              : comm.type === "email"
                              ? "bg-green-100 dark:bg-green-900"
                              : "bg-purple-100 dark:bg-purple-900"
                          }`}
                        >
                          {comm.type === "call" ? (
                            <Phone className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                          ) : comm.type === "email" ? (
                            <Mail className="h-5 w-5 text-green-600 dark:text-green-400" />
                          ) : (
                            <MessageSquare className="h-5 w-5 text-purple-600 dark:text-purple-400" />
                          )}
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center justify-between mb-2">
                            <h4 className="font-medium">{comm.subject}</h4>
                            <span className="text-xs text-muted-foreground">
                              {comm.date}
                            </span>
                          </div>
                          <p className="text-sm text-muted-foreground mb-2">
                            {comm.notes}
                          </p>
                          <div className="flex items-center space-x-2">
                            <Badge variant="outline">{comm.customerName}</Badge>
                            <Badge
                              variant={
                                comm.type === "call"
                                  ? "default"
                                  : comm.type === "email"
                                  ? "secondary"
                                  : "outline"
                              }
                            >
                              {comm.type === "call"
                                ? "Anruf"
                                : comm.type === "email"
                                ? "E-Mail"
                                : "Meeting"}
                            </Badge>
                          </div>
                        </div>
                      </div>
                    ))}
                </div>

                <div className="mt-6">
                  <MultiWindowDialog>
                    <DialogTrigger asChild>
                      <Button className="w-full">
                        <Plus className="h-4 w-4 mr-2" />
                        Neue Kommunikation erfassen
                      </Button>
                    </DialogTrigger>
                    <DialogFrame
                      title="Neue Kommunikation erfassen"
                      width="max-w-xl"
                      modal={false}
                      footer={
                        <div className="flex justify-end space-x-2">
                          <Button variant="outline">Abbrechen</Button>
                          <Button>Speichern</Button>
                        </div>
                      }
                    >
                      <DialogDescription className="pb-4">
                        Dokumentieren Sie eine Kundeninteraktion
                      </DialogDescription>
                      <div className="space-y-4">
                        <div>
                          <Label htmlFor="commCustomer">Kunde</Label>
                          <Select>
                            <SelectTrigger>
                              <SelectValue placeholder="Kunde auswählen" />
                            </SelectTrigger>
                            <SelectContent>
                              {customers.map((customer) => (
                                <SelectItem
                                  key={customer.id}
                                  value={customer.id}
                                >
                                  {customer.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label htmlFor="commType">
                            Art der Kommunikation
                          </Label>
                          <Select>
                            <SelectTrigger>
                              <SelectValue placeholder="Typ auswählen" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="call">Telefonat</SelectItem>
                              <SelectItem value="email">E-Mail</SelectItem>
                              <SelectItem value="meeting">Meeting</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label htmlFor="commSubject">Betreff</Label>
                          <Input
                            id="commSubject"
                            placeholder="Kurze Beschreibung"
                          />
                        </div>
                        <div>
                          <Label htmlFor="commNotes">Notizen</Label>
                          <Textarea
                            id="commNotes"
                            placeholder="Detaillierte Notizen..."
                            rows={4}
                          />
                        </div>
                      </div>
                    </DialogFrame>
                  </MultiWindowDialog>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="create" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Neuen Kunden anlegen</CardTitle>
                <CardDescription>
                  Erstellen Sie einen neuen Kunden mit vollständigen Stammdaten
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <h4 className="font-semibold">Grunddaten</h4>
                    <div className="space-y-4">
                      <div>
                        <Label htmlFor="customerName">Kundenname</Label>
                        <Input
                          id="customerName"
                          placeholder="Firmenname oder Name"
                        />
                      </div>
                      <div>
                        <Label htmlFor="customerType">Kundentyp</Label>
                        <Select>
                          <SelectTrigger>
                            <SelectValue placeholder="Kundentyp auswählen" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="private">Privat</SelectItem>
                            <SelectItem value="business">Geschäft</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label htmlFor="contactPerson">Ansprechpartner</Label>
                        <Input
                          id="contactPerson"
                          placeholder="Name des Ansprechpartners"
                        />
                      </div>
                      <div>
                        <Label htmlFor="phone">Telefon</Label>
                        <Input id="phone" placeholder="+49 xxx xxxxx" />
                      </div>
                      <div>
                        <Label htmlFor="email">E-Mail</Label>
                        <Input
                          id="email"
                          type="email"
                          placeholder="kunde@example.com"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <h4 className="font-semibold">Adresse & Details</h4>
                    <div className="space-y-4">
                      <div>
                        <Label htmlFor="address">Adresse</Label>
                        <Textarea
                          id="address"
                          placeholder="Vollständige Adresse"
                          rows={3}
                        />
                      </div>
                      <div>
                        <Label htmlFor="status">Status</Label>
                        <Select>
                          <SelectTrigger>
                            <SelectValue placeholder="Status auswählen" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="active">Aktiv</SelectItem>
                            <SelectItem value="prospect">
                              Interessent
                            </SelectItem>
                            <SelectItem value="inactive">Inaktiv</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label htmlFor="source">Kundenquelle</Label>
                        <Select>
                          <SelectTrigger>
                            <SelectValue placeholder="Wie haben Sie uns gefunden?" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="website">Website</SelectItem>
                            <SelectItem value="referral">Empfehlung</SelectItem>
                            <SelectItem value="advertising">Werbung</SelectItem>
                            <SelectItem value="trade-fair">Messe</SelectItem>
                            <SelectItem value="other">Sonstiges</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label htmlFor="notes">Notizen</Label>
                        <Textarea
                          id="notes"
                          placeholder="Zusätzliche Notizen zum Kunden..."
                          rows={3}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end space-x-4">
                  <Button variant="outline">Entwurf speichern</Button>
                  <Button>Kunde anlegen</Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
      {/* Temporarily disabled due to malformed attribute */}
      {/*
    <AdvancedFilterDialog 
      isOpen={showFilterDialog} 
      onClose={() => setShowFilterDialog(false)} 
      onSave={() => { setShowFilterDialog(false); }} 
      title=\"Erweiterten Filter konfigurieren\" 
    />
    */}
    </LayoutWithSidebar>
  );
};

export default Customers;
