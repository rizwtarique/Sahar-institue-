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

const FIELD_CLASS =
  'mt-1.5 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]/70 focus:border-[var(--sun-500)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/25';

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
      <div className="rounded-2xl border border-[var(--success)]/35 bg-[var(--success)]/10 p-6 text-[var(--text)]">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[var(--success)]" />
          <div>
            <h3 className="font-display text-lg font-bold">
              Counselling session requested
            </h3>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Thank you, <strong className="text-[var(--text)]">{confirmed.name}</strong>. Your preferred slot is{' '}
              <strong className="text-[var(--text)]">{confirmed.date}</strong> at{' '}
              <strong className="text-[var(--text)]">{confirmed.time}</strong>. Our admissions
              desk will confirm your appointment shortly.
            </p>
            <button
              type="button"
              onClick={() => setConfirmed(null)}
              className="mt-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-semibold text-[var(--text)] hover:border-[var(--sun-500)] cursor-pointer"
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
      className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] p-6 shadow-xs"
      noValidate
    >
      <div className="flex items-center gap-2 text-[var(--accent-text)] dark:text-[var(--sun-500)]">
        <Calendar className="h-5 w-5" />
        <h3 className="font-display text-lg font-bold text-[var(--text)]">
          Book a Counselling Session
        </h3>
      </div>
      <p className="mt-1 text-sm text-[var(--text-muted)]">
        Choose a preferred date and time for a one-on-one academic roadmap discussion at our Batla House campus.
      </p>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-[var(--danger)]/35 bg-[var(--danger)]/10 px-3.5 py-2.5 text-sm text-[var(--danger)]"
        >
          {error}
        </div>
      )}

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="cb-name" className="block text-xs font-semibold text-[var(--text)]">
            Student Name *
          </label>
          <input
            id="cb-name"
            type="text"
            required
            value={studentName}
            onChange={(e) => setStudentName(e.target.value)}
            placeholder="Full name"
            className={FIELD_CLASS}
          />
        </div>
        <div>
          <label htmlFor="cb-phone" className="block text-xs font-semibold text-[var(--text)]">
            Mobile Number *
          </label>
          <input
            id="cb-phone"
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="10-digit mobile number"
            className={FIELD_CLASS}
          />
        </div>
        <div>
          <label htmlFor="cb-program" className="block text-xs font-semibold text-[var(--text)]">
            Target Exam
          </label>
          <select
            id="cb-program"
            value={program}
            onChange={(e) => setProgram(e.target.value as 'JEE' | 'NEET' | 'OTHER')}
            className={FIELD_CLASS}
          >
            <option value="JEE">IIT-JEE (Main &amp; Advanced)</option>
            <option value="NEET">NEET-UG (Medical)</option>
            <option value="OTHER">Foundation / Other</option>
          </select>
        </div>
        <div>
          <label htmlFor="cb-date" className="block text-xs font-semibold text-[var(--text)]">
            Preferred Date *
          </label>
          <input
            id="cb-date"
            type="date"
            required
            min={new Date().toISOString().slice(0, 10)}
            value={appointmentDate}
            onChange={(e) => setAppointmentDate(e.target.value)}
            className={FIELD_CLASS}
          />
        </div>
      </div>

      <div className="mt-4">
        <label htmlFor="cb-time" className="block text-xs font-semibold text-[var(--text)]">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-[var(--accent-text)] dark:text-[var(--sun-500)]" />
            Preferred Time Slot
          </span>
        </label>
        <select
          id="cb-time"
          value={appointmentTime}
          onChange={(e) => setAppointmentTime(e.target.value)}
          className={FIELD_CLASS}
        >
          {TIME_SLOTS.map((slot) => (
            <option key={slot} value={slot}>
              {slot}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-4">
        <label htmlFor="cb-notes" className="block text-xs font-semibold text-[var(--text)]">
          Class / Questions (Optional)
        </label>
        <textarea
          id="cb-notes"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Current class, board, or questions for the counsellor"
          className={FIELD_CLASS}
        />
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="btn-press mt-5 w-full min-h-[44px] rounded-xl bg-[var(--sun-500)] px-5 py-3 text-sm font-semibold text-[var(--ink-950)] hover:bg-[var(--sun-300)] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
      >
        {submitting ? 'Booking slot…' : 'Confirm Counselling Request'}
      </button>
    </form>
  );
};
