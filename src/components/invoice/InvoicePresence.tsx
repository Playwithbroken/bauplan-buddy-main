import type {ComponentProps,ReactNode} from 'react';
import {DocumentOverviewPresence,DocumentPresence,DocumentPresenceField,type DocumentPresenceConfig} from '@/components/realtime/DocumentPresence';
import {INVOICE_PRESENCE_FIELD_LABELS,invoicePresenceApi,presenceNeedsNewSession,type InvoicePresenceData,type InvoicePresenceMode,type InvoicePresenceField as Field} from '@/services/api/invoicePresence.api';
const config:DocumentPresenceConfig<Field,InvoicePresenceData>={key:'invoice',api:invoicePresenceApi,needsNewSession:presenceNeedsNewSession,numberOf:data=>data.invoiceNumber,labels:INVOICE_PRESENCE_FIELD_LABELS,roles:['ADMIN','MANAGER'],regionLabel:'Mitarbeiter an dieser Rechnung',editingLabel:'bearbeitet Grunddaten'};
export function InvoicePresenceField({field,children}:{field:Field;children:ReactNode}){return <DocumentPresenceField field={field}>{children}</DocumentPresenceField>;}
export function InvoicePresence({invoiceId,...props}:{invoiceId:string;number:string;mode?:InvoicePresenceMode;children?:ReactNode}){return <DocumentPresence objectId={invoiceId} config={config} {...props}/>;}

export function InvoiceOverviewPresence(props: Omit<ComponentProps<typeof DocumentOverviewPresence>, 'roles' | 'fetchOverview'>) {
  return <DocumentOverviewPresence {...props} roles={config.roles} fetchOverview={invoicePresenceApi.overview} />;
}
