export type ExcelCalculationFieldType =
  | "text"
  | "number"
  | "boolean"
  | "select";

export type ExcelCalculationField = {
  id: string;
  label: string;
  type: ExcelCalculationFieldType;
  required?: boolean;
  unit?: string;
  excelCell: string;
  options?: string[];
};

export type ExcelCalculationOutput = {
  id: string;
  label: string;
  excelCell: string;
};

export type ExcelCalculationTemplate = {
  id: string;
  name: string;
  description: string;
  workbookFile: string;
  trade: string;
  bauteilType: string;
  requestKeywords: string[];
  quantityFieldId: string;
  unit: string;
  fields: ExcelCalculationField[];
  outputs: ExcelCalculationOutput[];
};

export const excelCalculationTemplates: ExcelCalculationTemplate[] = [
  {
    id: "railing",
    name: "Geländer",
    description: "Für Stahl- und Sondergeländer mit Montage und Oberfläche.",
    workbookFile: "Gelaender.xlsx",
    trade: "Metallbau",
    bauteilType: "Geländer",
    requestKeywords: ["gelaender", "gelander", "bruestung", "handlauf", "edelstahlgelaender"],
    quantityFieldId: "length",
    unit: "m",
    fields: [
      { id: "length", label: "Länge", type: "number", required: true, unit: "m", excelCell: "B5" },
      { id: "height", label: "Höhe", type: "number", required: true, unit: "m", excelCell: "B6" },
      { id: "material", label: "Material", type: "select", required: true, excelCell: "B7", options: ["Stahl S235", "Edelstahl", "Aluminium"] },
      { id: "surface", label: "Oberfläche", type: "select", required: true, excelCell: "B8", options: ["verzinkt", "lackiert", "roh", "pulverbeschichtet"] },
      { id: "fieldCount", label: "Anzahl Felder", type: "number", required: true, excelCell: "B9" },
      { id: "installation", label: "Montage", type: "boolean", required: true, excelCell: "B10" },
      { id: "location", label: "Ort", type: "text", required: true, excelCell: "B11" },
      { id: "specialExecution", label: "Sonderausführung", type: "text", excelCell: "B12" },
    ],
    outputs: [
      { id: "purchaseCost", label: "EK", excelCell: "F5" },
      { id: "salesCost", label: "VK", excelCell: "F6" },
      { id: "unitPrice", label: "Preis pro Meter", excelCell: "F7" },
      { id: "totalPrice", label: "Gesamtpreis", excelCell: "F8" },
    ],
  },
  {
    id: "stairs",
    name: "Treppen",
    description: "Für Treppenanlagen mit Stufenanzahl, Breite und Ausführung.",
    workbookFile: "Treppe.xlsx",
    trade: "Metallbau",
    bauteilType: "Treppenanlage",
    requestKeywords: ["treppe", "treppen", "stahltreppe", "aussentreppe", "innentreppe"],
    quantityFieldId: "stairCount",
    unit: "Stk",
    fields: [
      { id: "stairCount", label: "Anzahl", type: "number", required: true, excelCell: "B5" },
      { id: "width", label: "Breite", type: "number", required: true, unit: "m", excelCell: "B6" },
      { id: "stepCount", label: "Stufen", type: "number", required: true, excelCell: "B7" },
      { id: "material", label: "Material", type: "select", required: true, excelCell: "B8", options: ["Stahl S235", "Edelstahl", "Stahl verzinkt"] },
      { id: "installation", label: "Montage", type: "boolean", required: true, excelCell: "B9" },
      { id: "location", label: "Ort", type: "text", required: true, excelCell: "B10" },
      { id: "specialExecution", label: "Sonderausführung", type: "text", excelCell: "B11" },
    ],
    outputs: [
      { id: "purchaseCost", label: "EK", excelCell: "F5" },
      { id: "salesCost", label: "VK", excelCell: "F6" },
      { id: "unitPrice", label: "Preis pro Stück", excelCell: "F7" },
      { id: "totalPrice", label: "Gesamtpreis", excelCell: "F8" },
    ],
  },
  {
    id: "steel-beam",
    name: "Stahlträger",
    description: "Für Träger, Profile und Sonderstahlteile mit Zuschlägen.",
    workbookFile: "Stahltraeger.xlsx",
    trade: "Metallbau",
    bauteilType: "Stahlträger",
    requestKeywords: ["traeger", "trager", "stahltraeger", "heb", "hea", "ipe"],
    quantityFieldId: "length",
    unit: "m",
    fields: [
      { id: "length", label: "Länge", type: "number", required: true, unit: "m", excelCell: "B5" },
      { id: "quantity", label: "Anzahl", type: "number", required: true, excelCell: "B6" },
      { id: "profile", label: "Profil", type: "text", required: true, excelCell: "B7" },
      { id: "material", label: "Material", type: "select", required: true, excelCell: "B8", options: ["S235", "S355", "Edelstahl"] },
      { id: "surface", label: "Oberfläche", type: "select", excelCell: "B9", options: ["roh", "verzinkt", "lackiert"] },
      { id: "installation", label: "Montage", type: "boolean", required: true, excelCell: "B10" },
      { id: "location", label: "Ort", type: "text", required: true, excelCell: "B11" },
    ],
    outputs: [
      { id: "purchaseCost", label: "EK", excelCell: "F5" },
      { id: "salesCost", label: "VK", excelCell: "F6" },
      { id: "unitPrice", label: "Preis pro Meter", excelCell: "F7" },
      { id: "totalPrice", label: "Gesamtpreis", excelCell: "F8" },
    ],
  },
  {
    id: "canopy",
    name: "Vordächer",
    description: "Für Vordächer, Überdachungen und Wandkonsolen mit Eindeckung.",
    workbookFile: "Vordach.xlsx",
    trade: "Metallbau",
    bauteilType: "Vordach",
    requestKeywords: ["vordach", "ueberdachung", "glasdach", "eingangsdach"],
    quantityFieldId: "quantity",
    unit: "Stk",
    fields: [
      { id: "quantity", label: "Anzahl", type: "number", required: true, excelCell: "B5" },
      { id: "width", label: "Breite", type: "number", required: true, unit: "m", excelCell: "B6" },
      { id: "length", label: "Ausladung", type: "number", required: true, unit: "m", excelCell: "B7" },
      { id: "material", label: "Tragwerk", type: "select", required: true, excelCell: "B8", options: ["Stahl S235", "Edelstahl", "Aluminium"] },
      { id: "surface", label: "Oberfläche", type: "select", required: true, excelCell: "B9", options: ["verzinkt", "lackiert", "pulverbeschichtet"] },
      { id: "specialExecution", label: "Eindeckung / Sonderausführung", type: "text", excelCell: "B10" },
      { id: "installation", label: "Montage", type: "boolean", required: true, excelCell: "B11" },
      { id: "location", label: "Ort", type: "text", required: true, excelCell: "B12" },
    ],
    outputs: [
      { id: "purchaseCost", label: "EK", excelCell: "F5" },
      { id: "salesCost", label: "VK", excelCell: "F6" },
      { id: "unitPrice", label: "Preis pro Stück", excelCell: "F7" },
      { id: "totalPrice", label: "Gesamtpreis", excelCell: "F8" },
    ],
  },
  {
    id: "platform",
    name: "Podeste und Bühnen",
    description: "Für Arbeitsbühnen, Laufstege und Podeste mit Geländern.",
    workbookFile: "Podest_Buehne.xlsx",
    trade: "Metallbau",
    bauteilType: "Podest / Bühne",
    requestKeywords: ["podest", "buehne", "buhne", "laufsteg", "wartungssteg"],
    quantityFieldId: "quantity",
    unit: "Stk",
    fields: [
      { id: "quantity", label: "Anzahl", type: "number", required: true, excelCell: "B5" },
      { id: "width", label: "Breite", type: "number", required: true, unit: "m", excelCell: "B6" },
      { id: "length", label: "Länge", type: "number", required: true, unit: "m", excelCell: "B7" },
      { id: "material", label: "Material", type: "select", required: true, excelCell: "B8", options: ["Stahl S235", "S355", "Edelstahl"] },
      { id: "surface", label: "Oberfläche", type: "select", required: true, excelCell: "B9", options: ["verzinkt", "lackiert", "roh"] },
      { id: "fieldCount", label: "Geländerfelder", type: "number", excelCell: "B10" },
      { id: "installation", label: "Montage", type: "boolean", required: true, excelCell: "B11" },
      { id: "location", label: "Ort", type: "text", required: true, excelCell: "B12" },
    ],
    outputs: [
      { id: "purchaseCost", label: "EK", excelCell: "F5" },
      { id: "salesCost", label: "VK", excelCell: "F6" },
      { id: "unitPrice", label: "Preis pro Stück", excelCell: "F7" },
      { id: "totalPrice", label: "Gesamtpreis", excelCell: "F8" },
    ],
  },
  {
    id: "special-construction",
    name: "Sonderkonstruktionen",
    description: "Fallback für freie Metallbau-Konstruktionen mit manueller Prüfung.",
    workbookFile: "Sonderkonstruktion.xlsx",
    trade: "Metallbau",
    bauteilType: "Sonderkonstruktion",
    requestKeywords: ["sonderkonstruktion", "sonderteil", "stahlbau", "sonderbau", "metallbau"],
    quantityFieldId: "quantity",
    unit: "Stk",
    fields: [
      { id: "quantity", label: "Anzahl", type: "number", required: true, excelCell: "B5" },
      { id: "length", label: "Länge", type: "number", unit: "m", excelCell: "B6" },
      { id: "width", label: "Breite", type: "number", unit: "m", excelCell: "B7" },
      { id: "height", label: "Höhe", type: "number", unit: "m", excelCell: "B8" },
      { id: "profile", label: "Profil / Aufbau", type: "text", required: true, excelCell: "B9" },
      { id: "material", label: "Material", type: "select", required: true, excelCell: "B10", options: ["Stahl S235", "S355", "Edelstahl", "Aluminium"] },
      { id: "surface", label: "Oberfläche", type: "select", excelCell: "B11", options: ["verzinkt", "lackiert", "roh", "pulverbeschichtet"] },
      { id: "specialExecution", label: "Technische Beschreibung", type: "text", required: true, excelCell: "B12" },
      { id: "installation", label: "Montage", type: "boolean", required: true, excelCell: "B13" },
      { id: "location", label: "Ort", type: "text", required: true, excelCell: "B14" },
    ],
    outputs: [
      { id: "purchaseCost", label: "EK", excelCell: "F5" },
      { id: "salesCost", label: "VK", excelCell: "F6" },
      { id: "unitPrice", label: "Preis pro Stück", excelCell: "F7" },
      { id: "totalPrice", label: "Gesamtpreis", excelCell: "F8" },
    ],
  },
];
