export type CustomerProject = {
  id: string;
  name: string;
  status: string;
  revenue: number;
};

export type CustomerQuote = {
  id: string;
  amount: number;
  status: string;
  date: string;
};

export type CustomerInvoice = {
  id: string;
  amount: number;
  status: string;
  dueDate?: string;
  paidDate?: string;
};

export type CustomerCommunication = {
  date: string;
  type: "call" | "email" | "meeting";
  subject: string;
  notes: string;
};

export type CustomerRecord = {
  id: string;
  name: string;
  type: "private" | "business";
  status: "active" | "prospect" | "inactive";
  totalProjects: number;
  totalRevenue: number;
  lastContact: string;
  contact: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  projects: CustomerProject[];
  quotes: CustomerQuote[];
  invoices: CustomerInvoice[];
  communication: CustomerCommunication[];
};

export const customerRecords: CustomerRecord[] = [
  {
    id: "CUST-001",
    name: "Familie Müller",
    type: "private",
    status: "active",
    totalProjects: 3,
    totalRevenue: 1250000,
    lastContact: "2024-02-15",
    contact: "Hans Müller",
    phone: "+49 89 123456",
    email: "hans.mueller@email.com",
    address: "Musterstraße 12, 80331 München",
    notes: "Sehr zufriedener Kunde, plant weitere Projekte",
    projects: [
      { id: "PRJ-2024-001", name: "Wohnhaus München", status: "active", revenue: 450000 },
      { id: "PRJ-2023-002", name: "Gartenhaus", status: "completed", revenue: 75000 },
      { id: "PRJ-2022-001", name: "Carport", status: "completed", revenue: 25000 },
    ],
    quotes: [
      { id: "ANG-2024-001", amount: 450000, status: "sent", date: "2024-02-10" },
      { id: "ANG-2023-003", amount: 75000, status: "accepted", date: "2023-05-15" },
    ],
    invoices: [
      { id: "AR-2024-001", amount: 125000, status: "sent", dueDate: "2024-03-01" },
      { id: "AR-2023-002", amount: 75000, status: "paid", paidDate: "2023-06-15" },
    ],
    communication: [
      { date: "2024-02-15", type: "call", subject: "Projektbesprechung", notes: "Kunde sehr zufrieden mit Fortschritt" },
      { date: "2024-02-10", type: "email", subject: "Angebot versendet", notes: "Angebot für Dachausbau gesendet" },
      { date: "2024-01-20", type: "meeting", subject: "Baustellenbesichtigung", notes: "Gemeinsame Begehung der Baustelle" },
    ],
  },
  {
    id: "CUST-002",
    name: "TechCorp GmbH",
    type: "business",
    status: "active",
    totalProjects: 2,
    totalRevenue: 1800000,
    lastContact: "2024-02-10",
    contact: "Dr. Schmidt",
    phone: "+49 30 987654",
    email: "schmidt@techcorp.de",
    address: "Alexanderplatz 5, 10178 Berlin",
    notes: "Wichtiger Geschäftskunde, regelmäßige Projekte",
    projects: [
      { id: "PRJ-2024-002", name: "Bürogebäude Berlin", status: "active", revenue: 1200000 },
      { id: "PRJ-2023-003", name: "Serverraum", status: "completed", revenue: 600000 },
    ],
    quotes: [
      { id: "ANG-2024-002", amount: 1200000, status: "accepted", date: "2024-01-25" },
      { id: "ANG-2023-004", amount: 600000, status: "accepted", date: "2023-08-10" },
    ],
    invoices: [
      { id: "AR-2024-002", amount: 300000, status: "paid", paidDate: "2024-02-10" },
      { id: "AR-2023-003", amount: 600000, status: "paid", paidDate: "2023-09-15" },
    ],
    communication: [
      { date: "2024-02-10", type: "email", subject: "Zahlungseingang", notes: "Rechnung AR-2024-002 bezahlt" },
      { date: "2024-01-25", type: "meeting", subject: "Projektstart", notes: "Kick-off Meeting für Bürogebäude" },
      { date: "2024-01-15", type: "call", subject: "Vertragsverhandlung", notes: "Details zum neuen Projekt besprochen" },
    ],
  },
  {
    id: "CUST-003",
    name: "Hausverwaltung Nord",
    type: "business",
    status: "active",
    totalProjects: 1,
    totalRevenue: 180000,
    lastContact: "2024-01-31",
    contact: "Frau Weber",
    phone: "+49 40 555123",
    email: "weber@hausverwaltung-nord.de",
    address: "Hafenstraße 88, 20359 Hamburg",
    notes: "Hausverwaltung mit mehreren Objekten, potenziell weitere Aufträge",
    projects: [{ id: "PRJ-2024-003", name: "Dachsanierung Hamburg", status: "completed", revenue: 180000 }],
    quotes: [
      { id: "ANG-2024-003", amount: 75000, status: "pending", date: "2024-02-12" },
      { id: "ANG-2023-005", amount: 180000, status: "accepted", date: "2023-10-20" },
    ],
    invoices: [
      { id: "AR-2024-003", amount: 75000, status: "overdue", dueDate: "2024-02-20" },
      { id: "AR-2023-004", amount: 180000, status: "paid", paidDate: "2023-12-15" },
    ],
    communication: [
      { date: "2024-01-31", type: "call", subject: "Mahnung", notes: "Erinnerung an überfällige Rechnung" },
      { date: "2024-01-15", type: "meeting", subject: "Projektabnahme", notes: "Dachsanierung erfolgreich abgenommen" },
      { date: "2023-12-15", type: "email", subject: "Zahlungseingang", notes: "Abschlussrechnung bezahlt" },
    ],
  },
  {
    id: "CUST-004",
    name: "Familie Schmidt",
    type: "private",
    status: "prospect",
    totalProjects: 0,
    totalRevenue: 0,
    lastContact: "2024-02-20",
    contact: "Familie Schmidt",
    phone: "+49 351 123789",
    email: "schmidt@email.com",
    address: "Elbstraße 45, 01067 Dresden",
    notes: "Interessent für Einfamilienhaus, noch in Planungsphase",
    projects: [],
    quotes: [{ id: "ANG-2024-004", amount: 320000, status: "sent", date: "2024-02-15" }],
    invoices: [],
    communication: [
      { date: "2024-02-20", type: "meeting", subject: "Angebotsbesprechung", notes: "Kunde interessiert, möchte Zeit zum Nachdenken" },
      { date: "2024-02-15", type: "email", subject: "Angebot versendet", notes: "Detailliertes Angebot für Einfamilienhaus gesendet" },
      { date: "2024-02-01", type: "call", subject: "Erstkontakt", notes: "Kunde sucht Bauunternehmen für Eigenheim" },
    ],
  },
];

export const getCustomerStatusColor = (status: string) => {
  switch (status) {
    case "active":
      return "default";
    case "prospect":
      return "outline";
    case "inactive":
      return "secondary";
    default:
      return "outline";
  }
};

export const getCustomerStatusText = (status: string) => {
  switch (status) {
    case "active":
      return "Aktiv";
    case "prospect":
      return "Interessent";
    case "inactive":
      return "Inaktiv";
    default:
      return "Unbekannt";
  }
};

export const getCustomerTypeText = (type: string) => {
  switch (type) {
    case "private":
      return "Privat";
    case "business":
      return "Geschäft";
    default:
      return "Unbekannt";
  }
};
