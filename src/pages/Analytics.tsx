import { useAnalyticsPageState } from "@/components/analytics/useAnalyticsPageState";
import { Download, Layout } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AdvancedDashboard } from "@/components/analytics/AdvancedDashboard";
import { LayoutWithSidebar } from "@/components/LayoutWithSidebar";
import { PageHeaderCard } from "@/components/ui/page-patterns";

const Analytics = () => {
  const { timeRange, setTimeRange } = useAnalyticsPageState();

  return (
    <LayoutWithSidebar
      breadcrumbItems={[{ label: "Analytics" }]}
      pageTitle="Analytics"
    >
      <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <PageHeaderCard
          eyebrow="Analytics"
          title="Analytics"
          description="??bersicht ??ber Ihre Gesch??ftskennzahlen, Leistung und anpassbare Dashboards."
          actions={
            <div className="flex flex-col gap-2 sm:flex-row">
              <Select value={timeRange} onValueChange={setTimeRange}>
                <SelectTrigger className="h-10 w-full text-sm sm:w-[220px]">
                  <SelectValue placeholder="Zeitraum w??hlen" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1month">Letzter Monat</SelectItem>
                  <SelectItem value="3months">Letzte 3 Monate</SelectItem>
                  <SelectItem value="6months">Letzte 6 Monate</SelectItem>
                  <SelectItem value="1year">Letztes Jahr</SelectItem>
                  <SelectItem value="all">Alle Zeit</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="subtle" size="compact" className="w-full sm:w-auto">
                <Download className="mr-2 h-4 w-4" />
                Export
              </Button>
            </div>
          }
        />

        <Tabs defaultValue="overview" className="space-y-5">
          <TabsList className="grid h-auto grid-cols-2 gap-2 rounded-lg bg-muted/50 p-2 md:grid-cols-3 xl:grid-cols-5">
            <TabsTrigger value="overview">Übersicht</TabsTrigger>
            <TabsTrigger value="revenue">Umsatz</TabsTrigger>
            <TabsTrigger value="projects">Projekte</TabsTrigger>
            <TabsTrigger value="customers">Kunden</TabsTrigger>
            <TabsTrigger value="custom" className="col-span-2 md:col-span-1">
              <Layout className="mr-2 h-4 w-4" />
              Anpassbar
            </TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
            <div className="rounded-lg border border-border bg-card p-4 md:p-5">
              <AdvancedDashboard
                dashboardId="analytics-overview"
                editable={true}
              />
            </div>
          </TabsContent>

          <TabsContent value="revenue" className="space-y-6">
            <div className="rounded-lg border border-border bg-card p-4 md:p-5">
              <AdvancedDashboard
                dashboardId="analytics-revenue"
                editable={true}
              />
            </div>
          </TabsContent>

          <TabsContent value="projects" className="space-y-6">
            <div className="rounded-lg border border-border bg-card p-4 md:p-5">
              <AdvancedDashboard
                dashboardId="analytics-projects"
                editable={true}
              />
            </div>
          </TabsContent>

          <TabsContent value="customers" className="space-y-6">
            <div className="rounded-lg border border-border bg-card p-4 md:p-5">
              <AdvancedDashboard
                dashboardId="analytics-customers"
                editable={true}
              />
            </div>
          </TabsContent>

          <TabsContent value="custom" className="space-y-6">
            <div className="rounded-lg border border-border bg-card p-4 md:p-5">
              <AdvancedDashboard dashboardId="analytics-custom" editable={true} />
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </LayoutWithSidebar>
  );
};

export default Analytics;
