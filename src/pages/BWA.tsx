import React from "react";
import { LayoutWithSidebar } from "@/components/LayoutWithSidebar";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  TrendingUp,
  DollarSign,
  Download,
  Filter,
  ArrowUpRight,
  ArrowDownRight,
  Calculator,
  PieChart as PieChartIcon,
} from "lucide-react";
import { useBwaPageState } from "@/components/finance/useBwaPageState";
import { BWAStatement } from "@/components/finance/BWAStatement";
import { PageHeaderCard } from "@/components/ui/page-patterns";

const COLORS = ["#0088FE", "#00C49F", "#FFBB28", "#FF8042", "#8884d8"];
const MONTH_LABELS = ["Januar", "Februar", "März", "April", "Mai"];

export const BWA: React.FC = () => {
  const {
    year,
    setYear,
    month,
    setMonth,
    data,
    chartData,
    expenseBreakdown,
  } = useBwaPageState();

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat("de-DE", {
      style: "currency",
      currency: "EUR",
      maximumFractionDigits: 0,
    }).format(amount);

  const periodLabel = `${MONTH_LABELS[Number(month)] ?? "Zeitraum"} ${year}`;

  return (
    <LayoutWithSidebar
      breadcrumbItems={[
        { label: "Home", href: "/dashboard" },
        { label: "Finanzen", href: "/analytics" },
        { label: "BWA" },
      ]}
    >
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <PageHeaderCard
          eyebrow="Finanzen"
          title="BWA"
          description="Strategische Finanz??bersicht f??r die Gesch??ftsf??hrung mit Ertrags-, Kosten- und Ergebnisentwicklung je Zeitraum."
          actions={
            <div className="flex flex-col gap-2 rounded-lg border bg-slate-100 p-2 dark:bg-slate-900 sm:flex-row">
              <Select value={year} onValueChange={setYear}>
                <SelectTrigger className="h-10 w-full border-none bg-transparent shadow-none focus:ring-0 sm:w-[110px]">
                  <SelectValue placeholder="Jahr" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="2024">2024</SelectItem>
                  <SelectItem value="2023">2023</SelectItem>
                </SelectContent>
              </Select>
              <Select value={month} onValueChange={setMonth}>
                <SelectTrigger className="h-10 w-full border-none bg-transparent shadow-none focus:ring-0 sm:w-[150px]">
                  <SelectValue placeholder="Monat" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">Januar</SelectItem>
                  <SelectItem value="1">Februar</SelectItem>
                  <SelectItem value="2">M??rz</SelectItem>
                  <SelectItem value="3">April</SelectItem>
                  <SelectItem value="4">Mai</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="ghost" size="sm" className="h-10 px-3">
                <Download className="h-4 w-4" />
              </Button>
            </div>
          }
        />

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Card className="border-none bg-gradient-to-br from-blue-500 to-blue-600 text-white shadow-sm">
            <CardContent className="pt-6">
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <p className="text-sm font-medium uppercase tracking-wider opacity-80">
                    Umsatzerlöse
                  </p>
                  <p className="text-2xl font-bold">
                    {formatCurrency(data.revenue.totalRevenue)}
                  </p>
                </div>
                <div className="rounded-lg bg-white/20 p-2 backdrop-blur-sm">
                  <DollarSign className="h-5 w-5" />
                </div>
              </div>
              <div className="mt-4 flex items-center gap-1 text-xs font-medium">
                <Badge
                  variant="secondary"
                  className="gap-1 border-none bg-white/20 text-white hover:bg-white/30"
                >
                  <ArrowUpRight className="h-3 w-3" /> 12.5%
                </Badge>
                <span className="opacity-70">vs. Vormonat</span>
              </div>
            </CardContent>
          </Card>

          <Card className="border-none bg-gradient-to-br from-emerald-500 to-emerald-600 text-white shadow-sm">
            <CardContent className="pt-6">
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <p className="text-sm font-medium uppercase tracking-wider opacity-80">
                    Rohertrag
                  </p>
                  <p className="text-2xl font-bold">
                    {formatCurrency(data.profit.grossProfit)}
                  </p>
                </div>
                <div className="rounded-lg bg-white/20 p-2 backdrop-blur-sm">
                  <TrendingUp className="h-5 w-5" />
                </div>
              </div>
              <div className="mt-4 flex items-center gap-1 text-xs font-medium">
                <Badge
                  variant="secondary"
                  className="gap-1 border-none bg-white/20 text-white hover:bg-white/30"
                >
                  <ArrowUpRight className="h-3 w-3" /> 8.2%
                </Badge>
                <span className="opacity-70">
                  Marge: {data.profit.profitMargin.toFixed(1)}%
                </span>
              </div>
            </CardContent>
          </Card>

          <Card className="border-none bg-gradient-to-br from-indigo-500 to-purple-600 text-white shadow-sm">
            <CardContent className="pt-6">
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <p className="text-sm font-medium uppercase tracking-wider opacity-80">
                    EBIT
                  </p>
                  <p className="text-2xl font-bold">
                    {formatCurrency(data.profit.operatingProfit)}
                  </p>
                </div>
                <div className="rounded-lg bg-white/20 p-2 backdrop-blur-sm">
                  <Calculator className="h-5 w-5" />
                </div>
              </div>
              <div className="mt-4 flex items-center gap-1 text-xs font-medium">
                <Badge
                  variant="secondary"
                  className="border-none bg-white/20 text-white hover:bg-white/30"
                >
                  Stabil
                </Badge>
                <span className="opacity-70">Ziel: IST + 4%</span>
              </div>
            </CardContent>
          </Card>

          <Card className="border-none bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-sm">
            <CardContent className="pt-6">
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <p className="text-sm font-medium uppercase tracking-wider opacity-80">
                    Netto Cashflow
                  </p>
                  <p className="text-2xl font-bold">
                    {formatCurrency(data.profit.netProfit * 0.9)}
                  </p>
                </div>
                <div className="rounded-lg bg-white/20 p-2 backdrop-blur-sm">
                  <Filter className="h-5 w-5" />
                </div>
              </div>
              <div className="mt-4 flex items-center gap-1 text-xs font-medium">
                <Badge
                  variant="destructive"
                  className="gap-1 border-none bg-white/20 text-white hover:bg-white/30"
                >
                  <ArrowDownRight className="h-3 w-3" /> 2.1%
                </Badge>
                <span className="opacity-70">Liq. 2. Grades</span>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Ertrags- & Kostenstruktur</CardTitle>
              <CardDescription>
                Vergleich der Hauptkennzahlen für {periodLabel}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-[300px] w-full pt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} />
                    <YAxis hide />
                    <Tooltip
                      cursor={{ fill: "rgba(0,0,0,0.05)" }}
                      contentStyle={{
                        borderRadius: "8px",
                        border: "none",
                        boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
                      }}
                      formatter={(value: number) => formatCurrency(value)}
                    />
                    <Bar
                      dataKey="amount"
                      fill="#3B82F6"
                      radius={[4, 4, 0, 0]}
                      barSize={40}
                    >
                      {chartData.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={
                            entry.amount < 0
                              ? "#EF4444"
                              : index === 0
                                ? "#3B82F6"
                                : index === 3
                                  ? "#10B981"
                                  : "#6366F1"
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <CardTitle>Aufwand nach Kategorien</CardTitle>
                  <CardDescription>
                    Verteilung der betrieblichen Aufwendungen
                  </CardDescription>
                </div>
                <PieChartIcon className="h-5 w-5 text-muted-foreground" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="h-[300px] w-full pt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={expenseBreakdown}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={100}
                      paddingAngle={5}
                      dataKey="value"
                    >
                      {expenseBreakdown.map((_, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={COLORS[index % COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value: number) => formatCurrency(value)} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>

        <BWAStatement data={data} />
      </div>
    </LayoutWithSidebar>
  );
};

export default BWA;
