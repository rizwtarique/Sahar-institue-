import React, { useState } from 'react';
import { Calendar, CheckCircle2, Clock } from 'lucide-react';
import { api } from '../../lib/api';

const TIME_SLOTS = [
  '10:00 AM – 10:30 AM',
  '11:00 AM – 11:30 AM',
  '12:00 PM – 12:30 PM',
  '02:00 PM – 02:30 PM',
  '04:00 PM – 04:30 PM',
  '05:30 PM – 06:00 PM',
];

export const CounsellingBookingForm: React.FC = () => {
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const [studentName, setStudentName] = useState('');
  const [phone, setPhone] = useState('');
  const [program, setProgram] = useState<'JEE' | 'NEET' | 'OTHER'>('JEE');
  const [appointmentDate, setAppointmentDate] = useState(tomorrow);
  const [appointmentTime, setAppointmentTime] = useState(TIME_SLOTS[1]);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState<{ date: string; time: string; name: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await api.bookPublicAppointment({
        studentName: studentName.trim(),
        phone: phone.trim(),
        program,
        appointmentDate,
        appointmentTime,
        notes: notes.trim(),
      });
      setConfirmed({ date: appointmentDate, time: appointmentTime, name: studentName.trim() });
      setStudentName('');
      setPhone('');
      setNotes('');
    } catch (err) {
      setError((err as Error).message || 'Unable to book your counselling slot right now.');
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmed) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-emerald-950">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
          <div>
            <h3 className="font-['Plus_Jakarta_Sans'] text-lg font-bold">
              Counselling session requested
            </h3>
            <p className="mt-1 text-sm text-emerald-900">
              Thank you, {confirmed.name}. Your preferred slot is{' '}
              <strong>{confirmed.date}</strong> at <strong>{confirmed.time}</strong>. Our admissions
              desk will confirm your appointment shortly.
            </p>
            <button
              type="button"
              onClick={() => setConfirmed(null)}
              className="mt-4 rounded-lg border border-emerald-300 bg-white px-4 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
            >
              Book another slot
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-purple-100 bg-white p-6 shadow-xs"
      noValidate
    >
      <div className="flex items-center gap-2 text-[#5420B8]">
        <Calendar className="h-5 w-5" />
        <h3 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-[#171321]">
          Book a Counselling Session
        </h3>
      </div>
      <p className="mt-1 text-sm text-[#4F4A5C]">
        Choose a preferred date and time for a one-on-one academic roadmap discussion at our Batla House campus.
      </p>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="cb-name" className="block text-xs font-semibold text-[#171321]">
            Student Name *
          </label>
          <input
            id="cb-name"
            type="text"
            required
            value={studentName}
            onChange={(e) => setStudentName(e.target.value)}
            placeholder="Full name"
            className="mt-1.5 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-[#171321] focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
          />
        </div>
        <div>
          <label htmlFor="cb-phone" className="block text-xs font-semibold text-[#171321]">
            Mobile Number *
          </label>
          <input
            id="cb-phone"
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="10-digit mobile number"
            className="mt-1.5 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-[#171321] focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
          />
        </div>
        <div>
          <label htmlFor="cb-program" className="block text-xs font-semibold text-[#171321]">
            Target Exam
          </label>
          <select
            id="cb-program"
            value={program}
            onChange={(e) => setProgram(e.target.value as 'JEE' | 'NEET' | 'OTHER')}
            className="mt-1.5 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-[#171321] focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
          >
            <option value="JEE">IIT-JEE (Main &amp; Advanced)</option>
            <option value="NEET">NEET-UG (Medical)</option>
            <option value="OTHER">Foundation / Other</option>
          </select>
        </div>
        <div>
          <label htmlFor="cb-date" className="block text-xs font-semibold text-[#171321]">
            Preferred Date *
          </label>
          <input
            id="cb-date"
            type="date"
            required
            min={new Date().toISOString().slice(0, 10)}
            value={appointmentDate}
            onChange={(e) => setAppointmentDate(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-[#171321] focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
          />
        </div>
      </div>

      <div className="mt-4">
        <label htmlFor="cb-time" className="block text-xs font-semibold text-[#171321]">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-[#5420B8]" />
            Preferred Time Slot
          </span>
        </label>
        <select
          id="cb-time"
          value={appointmentTime}
          onChange={(e) => setAppointmentTime(e.target.value)}
          className="mt-1.5 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-[#171321] focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
        >
          {TIME_SLOTS.map((slot) => (
            <option key={slot} value={slot}>
              {slot}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-4">
        <label htmlFor="cb-notes" className="block text-xs font-semibold text-[#171321]">
          Class / Questions (Optional)
        </label>
        <textarea
          id="cb-notes"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Current class, board, or questions for the counsellor"
          className="mt-1.5 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-[#171321] focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
        />
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="mt-5 w-full rounded-xl bg-[#5420B8] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#431896] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? 'Booking slot…' : 'Confirm Counselling Request'}
      </button>
    </form>
  );
};
