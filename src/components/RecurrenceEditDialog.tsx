import React, { useState } from 'react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { DialogFrame } from '@/components/ui/dialog-frame';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Calendar, RefreshCw, Edit, AlertTriangle } from 'lucide-react';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import { StoredAppointment } from '@/services/appointmentService';
import { getRecurrenceInfo } from '@/hooks/useRecurringAppointments';
import { RecurrenceService } from '@/services/recurrenceService';

export type RecurrenceEditChoice = 'single' | 'series' | 'future';

interface RecurrenceEditDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (choice: RecurrenceEditChoice) => void;
  appointment: StoredAppointment | null;
  action: 'edit' | 'delete';
}

const RecurrenceEditDialog: React.FC<RecurrenceEditDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  appointment,
  action
}) => {
  const [selectedChoice, setSelectedChoice] = useState<RecurrenceEditChoice>('single');

  if (!appointment) {
    return null;
  }

  getRecurrenceInfo(appointment);
  const appointmentDate = new Date(appointment.date);

  const getActionText = () => {
    switch (action) {
      case 'edit':
        return 'bearbeiten';
      case 'delete':
        return 'loeschen';
      default:
        return 'aendern';
    }
  };

  const getActionIcon = () => {
    switch (action) {
      case 'edit':
        return <Edit className="h-5 w-5" />;
      case 'delete':
        return <AlertTriangle className="h-5 w-5" />;
      default:
        return <Edit className="h-5 w-5" />;
    }
  };

  const getActionColor = () => {
    switch (action) {
      case 'delete':
        return 'text-red-600 bg-red-50 border-red-200';
      default:
        return 'text-blue-600 bg-blue-50 border-blue-200';
    }
  };

  const handleConfirm = () => {
    onConfirm(selectedChoice);
    onClose();
  };

  const handleCancel = () => {
    setSelectedChoice('single');
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogFrame
        title={
          <span className="flex items-center gap-2">
            {getActionIcon()}
            Serientermin {getActionText()}
          </span>
        }
        description="Dieser Termin ist Teil einer Terminserie. Wie moechten Sie vorgehen?"
        width="max-w-xl"
        minWidth={560}
        onClose={handleCancel}
        footer={
          <>
            <Button variant="outline" onClick={handleCancel}>
              Abbrechen
            </Button>
            <Button
              onClick={handleConfirm}
              variant={action === 'delete' ? 'destructive' : 'default'}
            >
              {action === 'edit' ? 'Bearbeiten' : 'Loeschen'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className={`rounded-lg border p-4 ${getActionColor()}`}>
            <div className="mb-2 flex items-center gap-2">
              <RefreshCw className="h-4 w-4" />
              <span className="font-medium">{appointment.title}</span>
            </div>
            <div className="space-y-1 text-sm">
              <div className="flex items-center gap-2">
                <Calendar className="h-3 w-3" />
                <span>{format(appointmentDate, 'EEEE, dd.MM.yyyy', { locale: de })}</span>
                <span>um {appointment.startTime} Uhr</span>
              </div>
              {appointment.recurrencePattern && (
                <div className="text-xs text-gray-600">
                  {RecurrenceService.getRecurrenceDescription(appointment.recurrencePattern)}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-4">
            <Label className="text-base font-medium">
              Was moechten Sie {getActionText()}?
            </Label>

            <RadioGroup
              value={selectedChoice}
              onValueChange={(value: RecurrenceEditChoice) => setSelectedChoice(value)}
              className="space-y-3"
            >
              <div className="flex items-start space-x-2 rounded-lg border p-3 hover:bg-gray-50">
                <RadioGroupItem value="single" id="single" className="mt-0.5" />
                <div className="flex-1">
                  <Label htmlFor="single" className="cursor-pointer font-medium">
                    Nur diesen Termin
                  </Label>
                  <div className="mt-1 text-sm text-gray-600">
                    {action === 'edit'
                      ? 'Nur den Termin am ' + format(appointmentDate, 'dd.MM.yyyy', { locale: de }) + ' aendern. Die anderen Termine der Serie bleiben unveraendert.'
                      : 'Nur den Termin am ' + format(appointmentDate, 'dd.MM.yyyy', { locale: de }) + ' loeschen. Die anderen Termine der Serie bleiben bestehen.'}
                  </div>
                </div>
              </div>

              <div className="flex items-start space-x-2 rounded-lg border p-3 hover:bg-gray-50">
                <RadioGroupItem value="series" id="series" className="mt-0.5" />
                <div className="flex-1">
                  <Label htmlFor="series" className="cursor-pointer font-medium">
                    Alle Termine der Serie
                  </Label>
                  <div className="mt-1 text-sm text-gray-600">
                    {action === 'edit'
                      ? 'Alle Termine dieser Serie aendern (vergangene und zukuenftige).'
                      : 'Die gesamte Terminserie loeschen (alle vergangenen und zukuenftigen Termine).'}
                  </div>
                </div>
              </div>

              <div className="flex items-start space-x-2 rounded-lg border p-3 hover:bg-gray-50">
                <RadioGroupItem value="future" id="future" className="mt-0.5" />
                <div className="flex-1">
                  <Label htmlFor="future" className="cursor-pointer font-medium">
                    Diesen und alle zukuenftigen Termine
                  </Label>
                  <div className="mt-1 text-sm text-gray-600">
                    {action === 'edit'
                      ? 'Den Termin am ' + format(appointmentDate, 'dd.MM.yyyy', { locale: de }) + ' und alle zukuenftigen Termine dieser Serie aendern.'
                      : 'Den Termin am ' + format(appointmentDate, 'dd.MM.yyyy', { locale: de }) + ' und alle zukuenftigen Termine loeschen.'}
                  </div>
                </div>
              </div>
            </RadioGroup>
          </div>

          {action === 'delete' && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3">
              <div className="flex items-center gap-2 text-sm text-red-800">
                <AlertTriangle className="h-4 w-4" />
                <span className="font-medium">Achtung:</span>
              </div>
              <div className="mt-1 text-sm text-red-700">
                Diese Aktion kann nicht rueckgaengig gemacht werden.
              </div>
            </div>
          )}
        </div>
      </DialogFrame>
    </Dialog>
  );
};

export default RecurrenceEditDialog;
