/**
 * Copy to partner-runtime.js (see .gitignore) and add BEFORE partner.js in partner.html:
 *   <script src="partner-runtime.js"></script>
 *   <script src="partner.js" defer></script>
 *
 * Or set the same values as data-* attributes on <body> at deploy time (DigitalOcean, CI).
 * The public anon key is safe in the browser only if Row Level Security policies are correct.
 */
window.__DF_PARTNER_RUNTIME__ = {
  partnerApiBase: 'https://your-platform.example.com',
  supabaseUrl: 'https://YOUR_PROJECT_REF.supabase.co',
  supabaseAnonKey: 'YOUR_SUPABASE_ANON_KEY',
  enableSupabaseIntake: false,
  intakeTable: 'partner_intake_handoffs'
};
