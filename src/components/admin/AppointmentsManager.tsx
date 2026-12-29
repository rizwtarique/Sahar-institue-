import React, { useState } from 'react';
import { Calendar, Plus, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import type { CounsellingAppointment } from '../../lib/advancedTypes';
import { Button, Card, EmptyState } from '../ui/DawnUI';

interface AppointmentsManagerProps {
  token: string;
  appointments: CounsellingAppointment[];
  counsellors: string[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

const INPUT_CLASS =
  'rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none';

export const AppointmentsManager: React.FC<AppointmentsManagerProps> = ({
  token,
  appointments,
  counsellors,
  onRefresh,
  onToast,
}) => {
  const [aptName, setAptName] = useState('');
  const [aptPhone, setAptPhone] = useState('');
  const [aptProgram, setAptProgram] = useState<'JEE' | 'NEET' | 'OTHER'>('JEE');
  const [aptDate, setAptDate] = useState('');
  const [aptTime, setAptTime] = useState('11:00 AM');
  const [aptCounsellor, setAptCounsellor] = useState(counsellors[0] || '');
  const [busy, setBusy] = useState(false);

  const handleBookAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aptName || !aptPhone || !aptDate) return;
    setBusy(true);
    try {
      await api.createAppointment(token, {
        studentName: aptName,
        phone: aptPhone,
        program: aptProgram,
        appointmentDate: aptDate,
        appointmentTime: aptTime,
        counsellor: aptCounsellor,
      });
      setAptName('');
      setAptPhone('');
      await onRefresh();
      onToast('Counselling appointment scheduled.');
    } catch (err) {
      onToast((err as Error).message || 'Could not schedule appointment.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-[var(--text)]">
          Counselling Appointments
        </h2>
        <p className="text-sm text-[var(--text-muted)]">
          Manage campus and phone counselling sessions booked by parents or admissions staff.
        </p>
      </div>

      <Card className="p-4">
        <form
          onSubmit={handleBookAppointment}
          className="grid gap-3 sm:grid-cols-6"
        >
          <input
            type="text"
            placeholder="Student name"
            value={aptName}
            onChange={(e) => setAptName(e.target.value)}
            className={`${INPUT_CLASS} sm:col-span-2`}
            required
          />
          <input
            type="tel"
            placeholder="Mobile (10 digits)"
            value={aptPhone}
            onChange={(e) => setAptPhone(e.target.value)}
            className={INPUT_CLASS}
            required
          />
          <select
            value={aptProgram}
            onChange={(e) => setAptProgram(e.target.value as 'JEE' | 'NEET' | 'OTHER')}
            className={INPUT_CLASS}
          >
            <option value="JEE">JEE</option>
            <option value="NEET">NEET</option>
            <option value="OTHER">Other</option>
          </select>
          <input
            type="date"
            value={aptDate}
            onChange={(e) => setAptDate(e.target.value)}
            className={INPUT_CLASS}
            required
          />
          <input
            type="text"
            placeholder="11:00 AM"
            value={aptTime}
            onChange={(e) => setAptTime(e.target.value)}
            className={INPUT_CLASS}
            required
          />
          <div className="flex gap-2 sm:col-span-6">
            <input
              type="text"
              placeholder="Counsellor name"
              value={aptCounsellor}
              onChange={(e) => setAptCounsellor(e.target.value)}
              className={`flex-1 ${INPUT_CLASS}`}
            />
            <Button type="submit" variant="primary" size="sm" disabled={busy}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Schedule Session</span>
            </Button>
          </div>
        </form>
      </Card>

      <div className="grid gap-3 md:grid-cols-2">
        {appointments.length === 0 ? (
          <div className="md:col-span-2">
            <EmptyState
              title="No counselling appointments"
              description="No counselling appointments booked yet."
            />
          </div>
        ) : (
          appointments.map((apt) => (
            <Card key={apt.id} className="flex flex-col justify-between gap-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-[var(--text)]">{apt.studentName}</p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {apt.phone} · {apt.program} {apt.counsellor ? `· ${apt.counsellor}` : ''}
                  </p>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-text)]">
                    <Calendar className="h-3.5 w-3.5" />
                    {apt.appointmentDate} at {apt.appointmentTime}
                  </p>
                </div>
                <select
                  value={apt.status}
                  onChange={async (e) => {
                    try {
                      await api.updateAppointment(token, apt.id, {
                        status: e.target.value as CounsellingAppointment['status'],
                      });
                      await onRefresh();
                      onToast('Appointment status updated.');
                    } catch (err) {
                      onToast((err as Error).message || 'Could not update appointment.', 'error');
                    }
                  }}
                  className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--text)]"
                >
                  <option value="scheduled">Scheduled</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                  <option value="no_show">No Show</option>
                </select>
              </div>
              <div className="flex items-center justify-end border-t border-[var(--border)] pt-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await api.deleteAppointment(token, apt.id);
                      await onRefresh();
                      onToast('Appointment removed.');
                    } catch (err) {
                      onToast((err as Error).message || 'Could not remove appointment.', 'error');
                    }
                  }}
                  className="rounded-md p-1.5 text-[var(--danger)] hover:bg-[var(--danger)]/10 cursor-pointer"
                  title="Delete appointment"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
};
