interface ResLike {
  status: (code: number) => ResLike;
  json: (body: unknown) => void;
}

export default function handler(_req: unknown, res: ResLike): void {
  const supabaseConfigured = Boolean(
    (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.VITE_SUPABASE_URL) &&
      (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY),
  );
  res.status(200).json({ ok: true, supabaseConfigured });
}
