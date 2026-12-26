import React, { useState } from 'react';
import { Calendar, Plus, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import type { CounsellingAppointment } from '../../lib/advancedTypes';

interface AppointmentsManagerProps {
  token: string;
  appointments: CounsellingAppointment[];
  counsellors: string[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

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
        <h2 className="font-['Plus_Jakarta_Sans'] text-xl font-bold text-[#171321]">
          Counselling Appointments
        </h2>
        <p className="text-sm text-[#4F4A5C]">
          Manage campus and phone counselling sessions booked by parents or admissions staff.
        </p>
      </div>

      <form
        onSubmit={handleBookAppointment}
        className="grid gap-3 rounded-xl border border-purple-100 bg-white p-4 shadow-xs sm:grid-cols-6"
      >
        <input
          type="text"
          placeholder="Student name"
          value={aptName}
          onChange={(e) => setAptName(e.target.value)}
          className="rounded-lg border border-gray-300 px-3 py-2 text-xs sm:col-span-2"
          required
        />
        <input
          type="tel"
          placeholder="Mobile (10 digits)"
          value={aptPhone}
          onChange={(e) => setAptPhone(e.target.value)}
          className="rounded-lg border border-gray-300 px-3 py-2 text-xs"
          required
        />
        <select
          value={aptProgram}
          onChange={(e) => setAptProgram(e.target.value as 'JEE' | 'NEET' | 'OTHER')}
          className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs"
        >
          <option value="JEE">JEE</option>
          <option value="NEET">NEET</option>
          <option value="OTHER">Other</option>
        </select>
        <input
          type="date"
          value={aptDate}
          onChange={(e) => setAptDate(e.target.value)}
          className="rounded-lg border border-gray-300 px-3 py-2 text-xs"
          required
        />
        <input
          type="text"
          placeholder="11:00 AM"
          value={aptTime}
          onChange={(e) => setAptTime(e.target.value)}
          className="rounded-lg border border-gray-300 px-3 py-2 text-xs"
          required
        />
        <div className="flex gap-2 sm:col-span-6">
          <input
            type="text"
            placeholder="Counsellor name"
            value={aptCounsellor}
            onChange={(e) => setAptCounsellor(e.target.value)}
            className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-xs"
          />
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#5420B8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#431896]"
          >
            <Plus className="h-3.5 w-3.5" /> Schedule Session
          </button>
        </div>
      </form>

      <div className="grid gap-3 md:grid-cols-2">
        {appointments.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-500 md:col-span-2">
            No counselling appointments booked yet.
          </div>
        ) : (
          appointments.map((apt) => (
            <div
              key={apt.id}
              className="flex flex-col justify-between gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-[#171321]">{apt.studentName}</p>
                  <p className="text-xs text-[#6B6578]">
                    {apt.phone} · {apt.program} {apt.counsellor ? `· ${apt.counsellor}` : ''}
                  </p>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-[#5420B8]">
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
                  className="rounded-md border border-gray-300 bg-white px-2 py-1 text-xs"
                >
                  <option value="scheduled">Scheduled</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                  <option value="no_show">No Show</option>
                </select>
              </div>
              <div className="flex items-center justify-end border-t border-gray-100 pt-2">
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
                  className="rounded-md p-1.5 text-red-600 hover:bg-red-50"
                  title="Delete appointment"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
