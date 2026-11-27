import { fireEvent, render, screen } from "@testing-library/react";
import { TenderAutomaticCalculationPanel } from "./TenderAutomaticCalculationPanel";
import type { TenderAutomaticCalculationPlan } from "@/domain/tenderAutomaticCalculation";

const plan: TenderAutomaticCalculationPlan = { rows: [{ ordinal: "2", status: "review", reasons: ["Referenzmenge fehlt."] }], recipes: [], adoptions: [], readyCount: 2, reviewCount: 1, preservedCount: 3, netTotal: 2800 };
it("shows protected and open positions and requires rechecking dirty input", () => {
  const apply = jest.fn();
  const { rerender } = render(<TenderAutomaticCalculationPanel plan={plan} disabled onApply={apply} />);
  const button = screen.getByRole("button", { name: "Passende Ansätze vorbereiten" });
  expect(button).toBeDisabled();
  expect(screen.getByText(/3 bestehende Ansätze geschützt/)).toBeInTheDocument();
  fireEvent.click(screen.getByText("Was noch geprüft werden muss"));
  expect(screen.getByText(/Referenzmenge fehlt/)).toBeVisible();
  rerender(<TenderAutomaticCalculationPanel plan={plan} onApply={apply} />);
  fireEvent.click(button);
  expect(apply).toHaveBeenCalledTimes(1);
});
