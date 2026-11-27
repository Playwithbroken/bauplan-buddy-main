import {type ComponentProps,type ReactNode} from 'react';
import {DocumentOverviewPresence,DocumentPresence,DocumentPresenceField,type DocumentPresenceConfig} from '@/components/realtime/DocumentPresence';

import {QUOTE_PRESENCE_FIELD_LABELS,quotePresenceApi,presenceNeedsNewSession,quotePositionTarget,quotePositionTargetLabel,quotePositionFieldLabels,type QuotePositionField,type QuotePresenceData,type QuotePresenceMode,type QuotePresenceField as Field,type QuotePresenceTarget} from '@/services/api/quotePresence.api';
const config: DocumentPresenceConfig<QuotePresenceTarget, QuotePresenceData> = {
  key: 'quote', api: quotePresenceApi, needsNewSession: presenceNeedsNewSession,
  numberOf: data => data.quoteNumber, labels: QUOTE_PRESENCE_FIELD_LABELS,
  resolveLabel: quotePositionTargetLabel,
  roles: ['ADMIN', 'MANAGER', 'USER'], regionLabel: 'Mitarbeiter an diesem Angebot', editingLabel: 'bearbeitet den Entwurf',
};
export function QuotePresenceField({field,children}:{field:Field;children:ReactNode}){return <DocumentPresenceField field={field}>{children}</DocumentPresenceField>;}
export function QuotePositionPresence({id,number,field,children}:{id?:string;number:number;field?:QuotePositionField;children:ReactNode}) {
  const target = quotePositionTarget(id, field);
  if (!target) return <>{children}</>;
  const label = field ? `${quotePositionFieldLabels[field]} in Position ${number}` : `Bearbeitung von Position ${number}`;
  return <DocumentPresenceField field={target} label={label}>{children}</DocumentPresenceField>;
}
export function QuotePresence({quoteId,...props}:{quoteId:string;number:string;mode?:QuotePresenceMode;children?:ReactNode}){return <DocumentPresence objectId={quoteId} config={config} {...props}/>;}

export function QuoteOverviewPresence({ quoteIds, ...props }: Omit<ComponentProps<typeof DocumentOverviewPresence>, 'documentIds' | 'roles' | 'fetchOverview'> & { quoteIds: readonly string[] }) {
  return <DocumentOverviewPresence {...props} documentIds={quoteIds} roles={config.roles} fetchOverview={quotePresenceApi.overview} />;
}
