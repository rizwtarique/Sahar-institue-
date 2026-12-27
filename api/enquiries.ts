import { enquirySchema, isHoneypotTriggered } from '../src/lib/validation.js';
import {
  checkRateLimit,
  getClientIp,
  RATE_LIMITS,
  setRateLimitHeaders,
} from '../lib/security.js';
import { createServiceSupabase } from '../lib/serverAuth.js';

interface ReqLike {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}

interface ResLike {
  status: (code: number) => ResLike;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

function getBody(req: ReqLike): unknown {
  if (!req.body) return {};
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  return req.body;
}

export default async function handler(req: ReqLike, res: ResLike): Promise<void> {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const clientIp = getClientIp(req.headers);
  const rl = checkRateLimit(RATE_LIMITS.enquirySubmit, clientIp);
  setRateLimitHeaders(res, rl);
  if (!rl.allowed) {
    res.status(429).json({
      error: RATE_LIMITS.enquirySubmit.message || 'Too many requests. Please try again later.',
    });
    return;
  }

  const parsed = enquirySchema.safeParse(getBody(req));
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

  const supabase = createServiceSupabase();
  if (!supabase) {
    res.status(503).json({
      error: 'Enquiry storage is not configured on this deployment. Please contact admissions via WhatsApp or phone.',
    });
    return;
  }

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
