import { createClient } from '@supabase/supabase-js';
import { enquirySchema, isHoneypotTriggered } from '../src/lib/validation';

interface ReqLike {
  method?: string;
  body?: unknown;
}

interface ResLike {
  status: (code: number) => ResLike;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

export default async function handler(req: ReqLike, res: ResLike): Promise<void> {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const parsed = enquirySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Please check the highlighted fields.',
      fieldErrors: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  if (isHoneypotTriggered(parsed.data.website)) {
    res.status(201).json({
      ok: true,
      enquiry: { id: 'received', status: 'new' },
    });
    return;
  }

  const supabaseUrl = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    ''
  ).trim();
  const secretKey = (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ''
  ).trim();

  if (!supabaseUrl || !secretKey) {
    res.status(503).json({
      error: 'Enquiry storage is not configured on this deployment. Please contact admissions via WhatsApp or phone.',
    });
    return;
  }

  const supabase = createClient(supabaseUrl, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase
    .from('enquiries')
    .insert({
      student_name: parsed.data.studentName,
      parent_name: parsed.data.parentName || null,
      phone: parsed.data.phone,
      program: parsed.data.program,
      current_class: parsed.data.currentClass,
      preferred_callback_time: parsed.data.preferredCallbackTime || 'Anytime (10 AM – 7 PM)',
      consent_to_contact: true,
      status: 'new',
      source_page: parsed.data.sourcePage || '/',
    })
    .select('id, student_name, program, status, created_at')
    .single();

  if (error || !data) {
    console.error('Supabase enquiry insert error:', error?.message);
    res.status(500).json({ error: 'Unable to save enquiry right now. Please try again.' });
    return;
  }

  res.status(201).json({
    ok: true,
    enquiry: {
      id: String(data.id),
      studentName: String(data.student_name),
      program: data.program,
      status: data.status,
      createdAt: String(data.created_at),
    },
  });
}
