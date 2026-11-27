import type {
  TenderPlanQuantityComparison,
  TenderPlanQuantityUnit,
} from "@/domain/tenderPlanQuantity";

export type TenderPlanQuantityProposal = {
  tone: "neutral" | "success" | "warning";
  title: string;
  message: string;
  suggestedQuantity: number | null;
  canApplyToLvQuantity: boolean;
};

function formatQuantity(value: number) {
  return new Intl.NumberFormat("de-DE", {
    maximumFractionDigits: 3,
  }).format(value);
}

export function createTenderPlanQuantityProposal(
  comparison: TenderPlanQuantityComparison,
  unit: TenderPlanQuantityUnit,
): TenderPlanQuantityProposal {
  if (comparison.issues.includes("missing-coverage-label")) {
    return {
      tone: "warning",
      title: "Planbereich fehlt",
      message:
        "Jede bestätigte Teilmenge benötigt einen eindeutigen Planbereich, zum Beispiel Haus A-D oder Achse 1-4.",
      suggestedQuantity: null,
      canApplyToLvQuantity: false,
    };
  }

  if (comparison.issues.includes("duplicate-coverage-label")) {
    return {
      tone: "warning",
      title: "Planbereich doppelt erfasst",
      message:
        "Mindestens ein Planbereich wurde mehrfach bestätigt. Prüfen Sie die Belege, bevor Teilmengen addiert werden.",
      suggestedQuantity: null,
      canApplyToLvQuantity: false,
    };
  }

  if (comparison.issues.includes("unexpected-coverage-label")) {
    return {
      tone: "warning",
      title: "Unbekannten Planbereich prüfen",
      message:
        "Ein bestätigter Teilbereich steht nicht in der erwarteten Bereichsliste. Korrigieren Sie den Namen oder die erwarteten Bereiche.",
      suggestedQuantity: null,
      canApplyToLvQuantity: false,
    };
  }

  if (comparison.issues.includes("incomplete-plan-coverage")) {
    return {
      tone: "warning",
      title: "Planumfang unvollständig",
      message: `Noch nicht bestätigt: ${comparison.missingCoverageLabels.join(", ")}.`,
      suggestedQuantity: null,
      canApplyToLvQuantity: false,
    };
  }

  if (comparison.issues.includes("mixed-quantity-scope")) {
    return {
      tone: "warning",
      title: "Mengenart prüfen",
      message:
        "Bestätigte Gesamtmengen und Teilmengen dürfen nicht gemeinsam addiert werden. Legen Sie pro Beleg die richtige Mengenart fest.",
      suggestedQuantity: null,
      canApplyToLvQuantity: false,
    };
  }

  if (comparison.issues.includes("multiple-total-measurements")) {
    return {
      tone: "warning",
      title: "Doppelte Gesamtmenge prüfen",
      message:
        "Mehrere Belege sind als Gesamtmenge markiert. Bestätigen Sie nur eine Gesamtmenge oder kennzeichnen Sie echte Abschnitte als Teilmengen.",
      suggestedQuantity: null,
      canApplyToLvQuantity: false,
    };
  }

  if (comparison.status === "unit-conflict") {
    return {
      tone: "warning",
      title: "Einheit prüfen",
      message:
        "Die Planmessung hat eine andere Einheit als die LV-Position und wird nicht übernommen.",
      suggestedQuantity: null,
      canApplyToLvQuantity: false,
    };
  }

  if (comparison.status === "deviation") {
    const quantity = comparison.confirmedPlanQuantity;
    return {
      tone: "warning",
      title: "Planmenge weicht ab",
      message:
        quantity === null
          ? "Die Abweichung muss geprüft werden, bevor die LV-Menge geändert wird."
          : `Bestätigte Planmenge: ${formatQuantity(quantity)} ${unit}. Übernahme nur nach bewusster Prüfung.`,
      suggestedQuantity: quantity,
      canApplyToLvQuantity: quantity !== null,
    };
  }

  if (comparison.status === "matches") {
    return {
      tone: "success",
      title: "Planmenge plausibel",
      message: `LV und bestätigte Planmenge liegen innerhalb der Toleranz von ${formatQuantity(comparison.allowedDifference)} ${unit}.`,
      suggestedQuantity: comparison.confirmedPlanQuantity,
      canApplyToLvQuantity: false,
    };
  }

  if (comparison.status === "review-required") {
    const quantity = comparison.proposedPlanQuantity;
    return {
      tone: "neutral",
      title: "Planmessung bestätigen",
      message:
        quantity === null
          ? "Planstand, Revision und Messung müssen bestätigt werden, bevor die Menge freigegeben wird."
          : `Vorgeschlagene Planmenge: ${formatQuantity(quantity)} ${unit}. Erst bestätigen, dann als LV-Menge verwenden.`,
      suggestedQuantity: quantity,
      canApplyToLvQuantity: false,
    };
  }

  return {
    tone: "neutral",
    title: "Planbeleg fehlt",
    message:
      "Für diese LV-Position ist noch keine prüfbare Planmessung hinterlegt.",
    suggestedQuantity: null,
    canApplyToLvQuantity: false,
  };
}
