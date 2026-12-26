import { createServiceSupabase } from '../../lib/serverAuth.js';
import { PROSPECTUS_BUCKET } from '../../lib/integrations.js';

interface ReqLike {
  method?: string;
  url?: string;
  query?: Record<string, string | string[] | undefined>;
}

interface ResLike {
  status: (code: number) => ResLike;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
  redirect?: (status: number, url: string) => void;
  end?: (data?: string) => void;
}

function extractId(req: ReqLike): string {
  const qId = req.query?.id;
  if (typeof qId === 'string' && qId.trim()) {
    return qId.trim();
  }
  if (Array.isArray(qId) && qId[0]) {
    return qId[0].trim();
  }
  const pathOnly = (req.url || '').split('?')[0];
  const match = pathOnly.match(/\/api\/prospectus\/([^/]+)\/download$/i);
  return match?.[1] ? decodeURIComponent(match[1]) : '';
}

export default async function handler(req: ReqLike, res: ResLike): Promise<void> {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');

  if ((req.method || 'GET').toUpperCase() !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const id = extractId(req);
  if (!/^[a-zA-Z0-9_-]{6,64}$/.test(id)) {
    res.status(400).json({ error: 'Invalid prospectus identifier.' });
    return;
  }

  const supabase = createServiceSupabase();
  if (!supabase) {
    res.status(503).json({ error: 'Prospectus storage is not configured on this deployment.' });
    return;
  }

  const { data: row, error } = await supabase
    .from('prospectuses')
    .select('id, title, academic_year, file_path, published, is_archived')
    .eq('id', id)
    .eq('published', true)
    .eq('is_archived', false)
    .maybeSingle();

  if (error || !row || !row.file_path) {
    res.status(404).json({ error: 'Prospectus not found or unavailable.' });
    return;
  }

  const { data: signed, error: signErr } = await supabase.storage
    .from(PROSPECTUS_BUCKET)
    .createSignedUrl(String(row.file_path), 120);

  if (signErr || !signed?.signedUrl) {
    res.status(404).json({ error: 'Prospectus PDF file is not available in storage.' });
    return;
  }

  if (typeof res.redirect === 'function') {
    res.redirect(302, signed.signedUrl);
    return;
  }
  res.setHeader('Location', signed.signedUrl);
  res.status(302);
  res.end?.();
}
