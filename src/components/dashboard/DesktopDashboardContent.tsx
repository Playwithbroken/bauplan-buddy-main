import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  BarChart3,
  Calendar,
  FileText,
  FolderOpen,
  Receipt,
  ShoppingCart,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type DashboardIcon = "dashboard" | "projects" | "quotes" | "invoices" | "calendar" | "customers" | "operations";

const dashboardIcons = {
  dashboard: BarChart3,
  projects: FolderOpen,
  quotes: FileText,
  invoices: Receipt,
  calendar: Calendar,
  customers: Users,
  operations: ShoppingCart,
} satisfies Record<DashboardIcon, typeof BarChart3>;

export type DesktopDashboardMetric = {
  label: string;
  value: string;
  detail: string;
  href: string;
  icon: DashboardIcon;
  accent: string;
};

export type DesktopDashboardAction = {
  label: string;
  href: string;
  icon: DashboardIcon;
};

export type DesktopDashboardFocusItem = {
  id: string;
  title: string;
  subtitle: string;
  status: string;
  statusClassName: string;
  amountLabel?: string;
};

type Props = {
  metrics: DesktopDashboardMetric[];
  quickActions: DesktopDashboardAction[];
  focusItems: DesktopDashboardFocusItem[];
  renderActivityList: () => ReactNode;
};

export default function DesktopDashboardContent({
  metrics,
  quickActions,
  focusItems,
  renderActivityList,
}: Props) {
  return (
    <>
      <section className="grid min-w-0 gap-4 [overflow-wrap:anywhere] md:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => {
          const Icon = dashboardIcons[metric.icon];
          return (
            <Card
              key={metric.label}
              className={cn("border-l-4", metric.accent)}
            >
              <CardContent className="space-y-4 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-muted-foreground">
                      {metric.label}
                    </p>
                    <p className="mt-2 break-words text-3xl font-semibold tabular-nums tracking-tight">
                      {metric.value}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-md border bg-background p-2 text-muted-foreground">
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-muted-foreground">
                    {metric.detail}
                  </p>
                  <Button variant="outline" size="sm" asChild>
                    <Link to={metric.href}>Öffnen</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </section>

      <section className="grid min-w-0 gap-4 [overflow-wrap:anywhere] xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Heute wichtig</CardTitle>
            <p className="text-sm text-muted-foreground">
              Offene Rechnungen, Angebotsentwürfe und geplante Termine.
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            {focusItems.length ? (
              focusItems.map((item) => (
                <div
                  key={item.id}
                  className="grid min-w-0 gap-3 rounded-md border bg-background p-4 shadow-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{item.title}</p>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs ${item.statusClassName}`}
                      >
                        {item.status}
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {item.id} - {item.subtitle}
                    </p>
                  </div>
                  {item.amountLabel ? (
                    <p className="font-semibold">{item.amountLabel}</p>
                  ) : null}
                </div>
              ))
            ) : (
              <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                Keine offenen Aufgaben vorhanden.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Schnellstart</CardTitle>
            <p className="text-sm text-muted-foreground">
              Direkt in die wichtigsten lokalen Arbeitsbereiche springen.
            </p>
          </CardHeader>
          <CardContent className="grid gap-2">
            {quickActions.map((action) => {
              const Icon = dashboardIcons[action.icon];
              return (
                <Button
                  key={action.href}
                  variant="outline"
                  className="h-auto min-h-11 justify-start gap-2 whitespace-normal break-words text-left"
                  asChild
                >
                  <Link to={action.href}>
                    <Icon className="h-4 w-4" />
                    <span className="min-w-0">{action.label}</span>
                  </Link>
                </Button>
              );
            })}
          </CardContent>
        </Card>
      </section>

      {renderActivityList()}
    </>
  );
}
