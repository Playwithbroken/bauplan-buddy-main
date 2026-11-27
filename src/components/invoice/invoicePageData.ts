export type OutgoingInvoice = {
  id: string;
  customer: string;
  project: string;
  amount: number;
  status: "sent" | "paid" | "overdue" | "pending" | "draft";
  date: string;
  dueDate: string;
  paidDate: string | null;
  contact: string;
  phone: string;
  address: string;
  positions: Array<{
    id: number;
    description: string;
    quantity: number;
    unit: string;
    unitPrice: number;
    total: number;
  }>;
  paymentHistory: Array<{
    date: string;
    amount: number;
    method: string;
    reference: string;
  }>;
  pdfFile?: string;
};

export type IncomingInvoice = {
  id: string;
  supplier: string;
  project: string;
  amount: number;
  status: "pending" | "paid" | "overdue";
  date: string;
  dueDate: string;
  paidDate: string | null;
  contact: string;
  phone: string;
  address: string;
  description: string;
  pdfFile?: string;
};

export const formatInvoiceCurrency = (value: number) =>
  `EUR ${value.toLocaleString("de-DE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const getInvoiceStatusColor = (status: string) => {
  switch (status) {
    case "paid":
      return "default";
    case "sent":
      return "secondary";
    case "pending":
      return "outline";
    case "overdue":
      return "destructive";
    default:
      return "outline";
  }
};

export const getInvoiceStatusText = (status: string) => {
  switch (status) {
    case "paid":
      return "Bezahlt";
    case "sent":
      return "Versendet";
    case "pending":
      return "Ausstehend";
    case "overdue":
      return "Ueberfaellig";
    default:
      return "Unbekannt";
  }
};

export const demoOutgoingInvoices: OutgoingInvoice[] = [
  {
    id: "AR-2024-001",
    customer: "Familie Mueller",
    project: "Wohnhaus Muenchen",
    amount: 125000,
    status: "sent",
    date: "2024-02-01",
    dueDate: "2024-03-01",
    paidDate: null,
    contact: "Hans Mueller",
    phone: "+49 89 123456",
    address: "Musterstrasse 12, 80331 Muenchen",
    positions: [
      {
        id: 1,
        description: "Rohbau - 1. Rate",
        quantity: 1,
        unit: "Pauschal",
        unitPrice: 125000,
        total: 125000,
      },
    ],
    paymentHistory: [],
  },
  {
    id: "AR-2024-002",
    customer: "TechCorp GmbH",
    project: "Buerogebaeude Berlin",
    amount: 300000,
    status: "paid",
    date: "2024-01-15",
    dueDate: "2024-02-15",
    paidDate: "2024-02-10",
    contact: "Dr. Schmidt",
    phone: "+49 30 987654",
    address: "Alexanderplatz 5, 10178 Berlin",
    positions: [
      {
        id: 1,
        description: "Fundament - 1. Rate",
        quantity: 1,
        unit: "Pauschal",
        unitPrice: 300000,
        total: 300000,
      },
    ],
    paymentHistory: [
      {
        date: "2024-02-10",
        amount: 300000,
        method: "Ueberweisung",
        reference: "RE-2024-002",
      },
    ],
  },
  {
    id: "AR-2024-003",
    customer: "Hausverwaltung Nord",
    project: "Dachsanierung Hamburg",
    amount: 75000,
    status: "overdue",
    date: "2024-01-20",
    dueDate: "2024-02-20",
    paidDate: null,
    contact: "Frau Weber",
    phone: "+49 40 555123",
    address: "Hafenstrasse 88, 20359 Hamburg",
    positions: [
      {
        id: 1,
        description: "Dachdeckung - Abschluss",
        quantity: 1,
        unit: "Pauschal",
        unitPrice: 75000,
        total: 75000,
      },
    ],
    paymentHistory: [],
  },
];

export const demoIncomingInvoices: IncomingInvoice[] = [
  {
    id: "ER-2024-001",
    supplier: "Bauhaus AG",
    project: "Wohnhaus Muenchen",
    amount: 45000,
    status: "pending",
    date: "2024-02-05",
    dueDate: "2024-03-05",
    paidDate: null,
    contact: "Max Mustermann",
    phone: "+49 89 111222",
    address: "Bauhausstrasse 1, 80339 Muenchen",
    description: "Zement und Beton fuer Rohbau",
    pdfFile: "ER-2024-001_Bauhaus.pdf",
  },
  {
    id: "ER-2024-002",
    supplier: "Stahlbau Schmidt",
    project: "Buerogebaeude Berlin",
    amount: 85000,
    status: "paid",
    date: "2024-01-25",
    dueDate: "2024-02-25",
    paidDate: "2024-02-20",
    contact: "Peter Schmidt",
    phone: "+49 30 333444",
    address: "Stahlstrasse 15, 10115 Berlin",
    description: "Stahltraeger und Bewehrung",
    pdfFile: "ER-2024-002_Stahlbau.pdf",
  },
  {
    id: "ER-2024-003",
    supplier: "Dachdecker Meier",
    project: "Dachsanierung Hamburg",
    amount: 28000,
    status: "overdue",
    date: "2024-01-30",
    dueDate: "2024-02-28",
    paidDate: null,
    contact: "Klaus Meier",
    phone: "+49 40 555666",
    address: "Dachstrasse 8, 20095 Hamburg",
    description: "Dachziegel und Daemmung",
    pdfFile: "ER-2024-003_Dachdecker.pdf",
  },
];
