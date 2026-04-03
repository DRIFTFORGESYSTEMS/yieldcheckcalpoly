/**
 * Standalone /update-password route — invite & recovery flows.
 * Configure Supabase Auth redirect URLs to include:
 * https://partner.driftforgesystems.com/update-password/
 */

const HARDCODED_PARTNER_SUPABASE_URL = 'https://mkncjjrtywalnmsypnic.supabase.co';
const HARDCODED_PARTNER_SUPABASE_ANON_KEY = 'sb_publishable_zp8dPdWZThrTg_scOUevxA_O6A3n_NV';
const PARTNER_PORTAL_ORIGIN = 'https://partner.driftforgesystems.com';

function getSupabaseConfig() {
  const hostname =
    typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : '';
  if (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === 'partner.driftforgesystems.com' ||
    hostname === 'driftforgesystems.com' ||
    hostname === 'www.driftforgesystems.com'
  ) {
    return {
      url: HARDCODED_PARTNER_SUPABASE_URL.replace(/\/$/, ''),
      anonKey: String(HARDCODED_PARTNER_SUPABASE_ANON_KEY).trim()
    };
  }
  return { url: '', anonKey: '' };
}

function readSupabaseConnection() {
  const hard = getSupabaseConfig();
  if (hard.url && hard.anonKey) return hard;
  const env = typeof window !== 'undefined' && window._env_ && typeof window._env_ === 'object' ? window._env_ : {};
  let url = String(env.SUPABASE_URL ?? '').trim().replace(/\/$/, '');
  let anonKey = String(env.SUPABASE_ANON_KEY ?? '').trim();
  if (!url) url = HARDCODED_PARTNER_SUPABASE_URL.replace(/\/$/, '');
  if (!anonKey) anonKey = String(HARDCODED_PARTNER_SUPABASE_ANON_KEY).trim();
  return { url, anonKey };
}

function createClient() {
  const { url, anonKey } = readSupabaseConnection();
  const mod = globalThis.supabase;
  if (!url || !anonKey || !mod?.createClient) return null;
  return mod.createClient(url, anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
}

function showToast(msg, ok) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.toggle('pw-update-toast--ok', !!ok);
  t.classList.add('show');
  setTimeout(() => {
    t.classList.remove('show', 'pw-update-toast--ok');
  }, 2400);
}

function showForm() {
  document.getElementById('pw-status-busy')?.setAttribute('hidden', '');
  document.getElementById('pw-status-wait')?.setAttribute('hidden', '');
  const f = document.getElementById('pw-form');
  if (f) f.hidden = false;
}

function showWaitNoSession() {
  document.getElementById('pw-status-busy')?.setAttribute('hidden', '');
  const w = document.getElementById('pw-status-wait');
  if (w) w.hidden = false;
}

function setErr(msg) {
  const el = document.getElementById('pw-err');
  if (!el) return;
  if (msg) {
    el.textContent = msg;
    el.hidden = false;
  } else {
    el.textContent = '';
    el.hidden = true;
  }
}

function redirectToPortal() {
  window.location.replace(PARTNER_PORTAL_ORIGIN + '/');
}

document.addEventListener('DOMContentLoaded', () => {
  const sb = createClient();
  const busy = document.getElementById('pw-status-busy');
  const form = document.getElementById('pw-form');

  if (!sb) {
    if (busy) busy.textContent = 'Sign-in service unavailable on this host.';
    showWaitNoSession();
    return;
  }

  let formShown = false;

  const tryShowFromSession = (event, session) => {
    if (formShown) return;
    if (event === 'PASSWORD_RECOVERY') {
      formShown = true;
      showForm();
      return;
    }
    if (event === 'INITIAL_SESSION' && session) {
      formShown = true;
      showForm();
    }
  };

  sb.auth.onAuthStateChange((event, session) => {
    tryShowFromSession(event, session);
  });

  void sb.auth.getSession().then(({ data: { session } }) => {
    if (session && !formShown) {
      formShown = true;
      showForm();
    }
    if (!session && !formShown) {
      setTimeout(() => {
        if (!formShown) {
          if (busy) busy.setAttribute('hidden', '');
          showWaitNoSession();
        }
      }, 2800);
    }
  });

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    setErr('');
    const p1 = document.getElementById('pw-new')?.value || '';
    const p2 = document.getElementById('pw-confirm')?.value || '';
    if (p1.length < 6) {
      setErr('Minimum 6 characters.');
      return;
    }
    if (p1 !== p2) {
      setErr('Passwords do not match.');
      return;
    }
    const btn = document.getElementById('pw-submit');
    if (btn) btn.disabled = true;
    const { error } = await sb.auth.updateUser({ password: p1 });
    if (btn) btn.disabled = false;
    if (error) {
      setErr(error.message || 'Update failed.');
      return;
    }
    showToast('Credentials Hardened', true);
    setTimeout(redirectToPortal, 900);
  });
});
