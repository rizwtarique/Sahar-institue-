/**
 * One-time secure administrator provisioning script for Supabase Auth.
 * NEVER hardcode passwords in this file. Pass values via environment variables:
 *
 *   SUPABASE_URL="https://<project>.supabase.co" \
 *   SUPABASE_SERVICE_ROLE_KEY="<service-role-key>" \
 *   ADMIN_EMAIL="rizwtarique4@gmail.com" \
 *   ADMIN_PASSCODE="<choose-strong-password>" \
 *   npx tsx scripts/setup-admin.ts
 */
import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';

async function main() {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    ''
  ).trim();
  const serviceKey = (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ''
  ).trim();
  const adminEmail = (process.env.ADMIN_EMAIL || 'rizwtarique4@gmail.com').trim().toLowerCase();
  const adminPassword = (process.env.ADMIN_PASSCODE || '').trim();

  if (!url || !serviceKey) {
    console.error('Error: Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SECRET_KEY).');
    process.exit(1);
  }
  if (adminPassword.length < 8) {
    console.error('Error: Set ADMIN_PASSCODE (at least 8 characters) in your environment.');
    process.exit(1);
  }

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Check if admin account already exists
  const { data: listData, error: listError } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  if (listError) {
    console.error('Failed to list Supabase users:', listError.message);
    process.exit(1);
  }

  const existing = (listData.users || []).find(
    (u) => u.email?.toLowerCase() === adminEmail,
  );

  let userId: string;
  if (existing) {
    const { data: updated, error: updateError } = await supabase.auth.admin.updateUserById(
      existing.id,
      {
        password: adminPassword,
        email_confirm: true,
        app_metadata: { ...(existing.app_metadata || {}), role: 'admin' },
      },
    );
    if (updateError || !updated.user) {
      console.error('Failed to update administrator account:', updateError?.message);
      process.exit(1);
    }
    userId = updated.user.id;
    console.log(`Updated existing Supabase Auth admin user: ${adminEmail}`);
  } else {
    const { data: created, error: createError } = await supabase.auth.admin.createUser({
      email: adminEmail,
      password: adminPassword,
      email_confirm: true,
      app_metadata: { role: 'admin' },
      user_metadata: { full_name: 'SAHAR INSTITUTE Admin' },
    });
    if (createError || !created.user) {
      console.error('Failed to create administrator account:', createError?.message);
      process.exit(1);
    }
    userId = created.user.id;
    console.log(`Created new Supabase Auth admin user: ${adminEmail}`);
  }

  // Ensure matching profiles row exists with role = 'admin'
  const { error: profileError } = await supabase.from('profiles').upsert(
    {
      id: userId,
      full_name: 'SAHAR INSTITUTE Admin',
      role: 'admin',
    },
    { onConflict: 'id' },
  );

  if (profileError) {
    console.warn(
      'Warning: auth user is ready with app_metadata.role=admin, but upserting public.profiles failed:',
      profileError.message,
    );
  } else {
    console.log('Verified public.profiles role = "admin".');
  }

  console.log('Admin setup complete. No password was printed or stored in source code.');
}

main().catch((err) => {
  console.error('Unexpected error during admin setup:', err instanceof Error ? err.message : err);
  process.exit(1);
});
