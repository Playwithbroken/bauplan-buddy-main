import { useMemo, useState } from "react";
import financialReportingService from "@/services/financialReportingService";

export function useBwaPageState() {
  const [year, setYear] = useState("2024");
  const [month, setMonth] = useState("3");

  const period = useMemo(
    () =>
      financialReportingService.createMonthlyPeriod(
        parseInt(year),
        parseInt(month)
      ),
    [year, month]
  );

  const data = useMemo(
    () => financialReportingService.generateProfitLossStatement(period),
    [period]
  );

  const ratios = useMemo(
    () => financialReportingService.generateFinancialRatios(period),
    [period]
  );

  const chartData = useMemo(
    () => [
      { name: "Umsatz", amount: data.revenue.totalRevenue },
      { name: "Aufwand", amount: data.expenses.totalExpenses },
      { name: "Rohertrag", amount: data.profit.grossProfit },
      { name: "Ergebnis", amount: data.profit.netProfit },
    ],
    [data]
  );

  const expenseBreakdown = useMemo(
    () =>
      Object.entries(data.expenses.expensesByCategory).map(([name, value]) => ({
        name: name.charAt(0).toUpperCase() + name.slice(1),
        value,
      })),
    [data]
  );

  return {
    year,
    setYear,
    month,
    setMonth,
    period,
    data,
    ratios,
    chartData,
    expenseBreakdown,
  };
}
