export const INSTITUTE_CONFIG = {
  brandName: 'SAHAR INSTITUTE',
  locationShort: 'Batla House, Okhla, Delhi',
  addressLine: 'Batla House, Okhla, New Delhi (Confirm exact street address before launch)',
  officeHours: 'Mon – Sat · Confirm official timings before launch',
  phone: (import.meta.env.VITE_INSTITUTE_PHONE as string | undefined)?.trim() || '',
  whatsapp: (import.meta.env.VITE_WHATSAPP_NUMBER as string | undefined)?.trim() || '',
  email: (import.meta.env.VITE_INSTITUTE_EMAIL as string | undefined)?.trim() || '',
};
