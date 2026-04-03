/**
 * Partner portal bundle. Vault (purple UI) uses localStorage keys pp_vault_*,
 * pp_ledger_v1, pp_logic_briefs only — never send those payloads over the network.
 * Loaded as type="module"; inline handlers use globalThis exports at end of file.
 */

function readPartnerRuntimeConfig() {
  const b = document.body;
  const w =
    typeof window !== 'undefined' && window.__DF_PARTNER_RUNTIME__ && typeof window.__DF_PARTNER_RUNTIME__ === 'object'
      ? window.__DF_PARTNER_RUNTIME__
      : {};
  const truthy = (v) => v === true || v === 'true' || v === '1';
  return {
    partnerApiBase: String(w.partnerApiBase ?? b.getAttribute('data-partner-api-base') ?? '').replace(/\/$/, ''),
    supabaseUrl: String(w.supabaseUrl ?? b.getAttribute('data-supabase-url') ?? '').replace(/\/$/, ''),
    supabaseAnonKey: String(w.supabaseAnonKey ?? b.getAttribute('data-supabase-anon-key') ?? ''),
    enableSupabaseIntake: truthy(w.enableSupabaseIntake ?? b.getAttribute('data-enable-supabase-intake')),
    intakeTable: String(w.intakeTable ?? b.getAttribute('data-supabase-intake-table') ?? 'partner_intake_handoffs')
  };
}

/**
 * Partner portal Supabase — hardwired URL + publishable key for localhost and production host
 * (bypasses DigitalOcean env until stable). Replace `HARDCODED_PARTNER_SUPABASE_ANON_KEY` with the
 * full key from Supabase → Project Settings → API if yours is longer than the prefix shown.
 */
const HARDCODED_PARTNER_SUPABASE_URL = 'https://mkncjjrtywalnmsypnic.supabase.co';
const HARDCODED_PARTNER_SUPABASE_ANON_KEY = 'sb_publishable_zp8dPdWZThrTg_scOUevxA_O6A3n_NV';

function getSupabaseConfig() {
  const hostname =
    typeof window !== 'undefined' && window.location && window.location.hostname
      ? window.location.hostname
      : '';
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

/**
 * Fallback: `window._env_` (DigitalOcean), `data-supabase-*` on body, `__DF_PARTNER_RUNTIME__`,
 * then hardcoded partner project so preview hosts and alternate domains still get a client.
 */
function readSupabaseConnection() {
  const hard = getSupabaseConfig();
  if (hard.url && hard.anonKey) return hard;

  const env =
    typeof window !== 'undefined' && window._env_ && typeof window._env_ === 'object' ? window._env_ : {};
  const cfg = readPartnerRuntimeConfig();
  let url = String(env.SUPABASE_URL ?? cfg.supabaseUrl ?? '')
    .trim()
    .replace(/\/$/, '');
  let anonKey = String(env.SUPABASE_ANON_KEY ?? cfg.supabaseAnonKey ?? '').trim();
  if (!url) url = HARDCODED_PARTNER_SUPABASE_URL.replace(/\/$/, '');
  if (!anonKey) anonKey = String(HARDCODED_PARTNER_SUPABASE_ANON_KEY).trim();
  return { url, anonKey };
}

function getSupabaseUmdModule() {
  const g = typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : undefined;
  if (!g) return undefined;
  return g.supabase;
}

function createSupabaseBrowserClient() {
  const { url, anonKey } = readSupabaseConnection();
  if (!url || !anonKey) return null;
  const mod = getSupabaseUmdModule();
  if (!mod || typeof mod.createClient !== 'function') {
    console.warn('[DF Partner] supabase UMD missing — load @supabase/supabase-js before partner.js');
    return null;
  }
  try {
    const client = mod.createClient(url, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    console.log('Sovereign Handshake Active');
    return client;
  } catch (e) {
    console.warn('[DF Partner] Supabase createClient failed', e);
    return null;
  }
}

let __dfSupabaseCached;
function getSupabaseClient() {
  if (__dfSupabaseCached !== undefined) return __dfSupabaseCached;
  __dfSupabaseCached = createSupabaseBrowserClient();
  return __dfSupabaseCached;
}

const PARTNER_INTAKES_TABLE = 'partner_intakes';

let __dfPasswordRecoveryActive = false;

/**
 * partner_intakes RLS is scoped to role `authenticated`; inserts must use a user JWT.
 */
async function ensurePartnerAuthSession(sb) {
  if (!sb || typeof sb.auth?.getSession !== 'function') return null;
  let {
    data: { session },
    error: getErr
  } = await sb.auth.getSession();
  if (getErr) console.warn('[DF Partner] getSession', getErr.message);
  if (!session && typeof sb.auth.refreshSession === 'function') {
    const { data: ref, error: refErr } = await sb.auth.refreshSession();
    if (refErr) console.warn('[DF Partner] refreshSession', refErr.message);
    session = ref?.session ?? null;
  }
  return session || null;
}

async function syncIntakeHandoffToSupabase(payload, cfg) {
  const sb = getSupabaseClient();
  if (!sb || !cfg?.intakeTable) return;
  try {
    const { error } = await sb.from(cfg.intakeTable).insert({
      attested_at: payload.attestedAt,
      payload_json: payload
    });
    if (error) console.warn('[DF Partner] Supabase intake:', error.message);
  } catch (e) {
    console.warn('[DF Partner] Supabase intake', e);
  }
}

const LS_DEMO = 'pp_demo_unlock';
const LS_UNLOCK = 'pp_pricing_unlocked';
function isDemoUnlocked() {
  return true;
}
const LS_ROLO = 'pp_vault_rolo';
const LS_GOAL = 'pp_vault_goal';
const LS_STRAT = 'pp_vault_strat';
const LS_MEET = 'pp_vault_meet';
const LS_FOLLOW = 'pp_vault_follow';

const LS_DISPLAY_NAME = 'pp_partner_display_name';
const LS_PARTNER_EMAIL = 'pp_partner_email';
const LS_CAP = 'pp_capacity_signal';
const LS_LOGIN_UNTIL = 'pp_login_until';
const LS_LEDGER = 'pp_ledger_v1';
const LS_BRIEF = 'pp_logic_briefs';
const LS_CLIENT_BOOK = 'pp_client_book_mock';
const LS_LEAK_FRICTION = 'pp_leak_friction_v1';
const LS_INTAKE_DRAFT = 'pp_intake_draft_v4';
const INTAKE_CB_IDS = ['agreement-checkbox'];
const INTAKE_RADIO_NAMES = ['intake-literacy', 'intake-internet'];

const LEAK_ITEMS = [
  { key: 'leadDecay', name: 'Lead Decay', desc: 'Incoming inquiries are not responded to within 15 minutes.' },
  { key: 'paperDigital', name: 'Paper-to-Digital Friction', desc: 'Field data is manually re-entered into the office system.' },
  { key: 'memoryGap', name: 'The “Memory” Gap', desc: 'Historical client data is stored in employee text threads/personal phones.' },
  { key: 'unbilledDrift', name: 'Unbilled Service Drift', desc: 'On-site changes or “quick fixes” are performed but never invoiced.' },
  { key: 'verificationBlackout', name: 'Verification Blackout', desc: 'Zero timestamped photo/GPS evidence of site arrival or departure.' },
  { key: 'estimatingInaccuracy', name: 'Estimating Inaccuracy', desc: 'Quotes are based on “gut feeling” rather than live overhead/margin logic.' },
  { key: 'paymentLag', name: 'Payment Lag', desc: 'Invoice collection takes longer than 14 days post-fulfillment.' },
  { key: 'liabilityHole', name: 'The Liability Hole', desc: 'No digital record of client “sign-off” before technicians leave the site.' },
  { key: 'clientBlindness', name: 'Client Blindness', desc: 'Customers have to call/text to ask for the current status of their project.' },
  { key: 'complianceExpiry', name: 'Compliance Expiry', desc: 'Insurance or license renewals are tracked manually or not at all.' }
];

/** Fulfillment preview lines for intake — maps to Competitor Friction Index themes. */
const INTAKE_FRICTION_INDEX = {
  jobber:
    'Jobber — friction index: modular add-ons vs. one branded closeout narrative; watch NoteRelay + CloseDoc gaps on post-visit summaries.',
  servicetitan:
    'ServiceTitan — seat cost & complexity; prospects often want advisor-lighter docs — confirm Technician vs Advisor labels early.',
  housecall:
    'Housecall Pro — invoice-to-field handoffs; photo/signature liability and standardized PDF expectations.',
  fieldpulse:
    'FieldPulse — smaller-stack ops; CloseDoc + NoteRelay gaps often surface first on intake.',
  workiz:
    'Workiz — estimate-to-job documentation consistency; align job closeout titling with fulfillment.',
  jobnimbus:
    'JobNimbus — contractor workflow variance; flag mixed mobile capture paths in notes if needed.',
  simpro:
    'Simpro — deeper field/org surface area; integration constraints — expand in optional notes.',
  'none-paper':
    'Greenfield / paper — highest documentation lift; full gap matrix review typical.',
  'other-stack':
    'Mixed / other — fulfillment maps Competitor Friction Index manually; name systems in optional notes.'
};

function updateIntakeFrictionHint() {
  const sel = document.getElementById('current-software');
  const out = document.getElementById('intake-friction-hint');
  if (!out) return;
  const v = sel && sel.value;
  out.textContent = v
    ? INTAKE_FRICTION_INDEX[v] || 'Fulfillment scores friction on first call from your selection.'
    : 'Pick a platform to preview fulfillment friction themes for handoff.';
  updateIntakeStackOtherWrap();
}

function updateIntakeStackOtherWrap() {
  document.getElementById('intake-stack-other-wrap')?.classList.toggle('show', document.getElementById('current-software')?.value === 'other-stack');
}

function intakeRefreshTapVisuals() {
  document.querySelectorAll('[data-intake-toggle]').forEach((btn) => {
    const el = document.getElementById(btn.dataset.intakeToggle);
    const on = !!(el && el.checked);
    btn.classList.toggle('is-on', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  document.querySelectorAll('[data-intake-radio]').forEach((btn) => {
    const name = btn.dataset.intakeRadio;
    const val = btn.dataset.intakeRadioValue;
    const r = document.querySelector(`input[name="${name}"][value="${val}"]`);
    const on = !!(r && r.checked);
    btn.classList.toggle('is-on', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}

function saveIntakeDraft() {
  try {
    const d = {
      co: document.getElementById('intake-co')?.value ?? '',
      dealValue: document.getElementById('intake-deal-value')?.value ?? '',
      name: document.getElementById('intake-name')?.value ?? '',
      em: document.getElementById('intake-em')?.value ?? '',
      tierIdx: document.getElementById('intake-tier')?.selectedIndex ?? 0,
      vertical: document.getElementById('industry-gate')?.value ?? '',
      techCount: document.getElementById('tech-count')?.value ?? '',
      stack: document.getElementById('current-software')?.value ?? '',
      stackOther: document.getElementById('stack-details')?.value ?? '',
      notes: document.getElementById('optional-notes')?.value ?? '',
      leak: loadLeakState(),
      checkboxes: {},
      radios: {}
    };
    INTAKE_CB_IDS.forEach((id) => {
      d.checkboxes[id] = !!document.getElementById(id)?.checked;
    });
    INTAKE_RADIO_NAMES.forEach((n) => {
      d.radios[n] = document.querySelector(`input[name="${n}"]:checked`)?.value ?? '';
    });
    localStorage.setItem(LS_INTAKE_DRAFT, JSON.stringify(d));
  } catch (_) {}
}

function loadIntakeDraft() {
  try {
    const raw = localStorage.getItem(LS_INTAKE_DRAFT);
    if (!raw) {
      intakeRefreshTapVisuals();
      return;
    }
    const d = JSON.parse(raw);
    if (d.leak && typeof d.leak === 'object') saveLeakState(d.leak);
    const setv = (id, v) => {
      const el = document.getElementById(id);
      if (el && v !== undefined && v !== null) el.value = String(v);
    };
    if (d.co !== undefined) setv('intake-co', d.co);
    if (d.dealValue !== undefined) setv('intake-deal-value', d.dealValue);
    if (d.name !== undefined) setv('intake-name', d.name);
    if (d.em !== undefined) setv('intake-em', d.em);
    const tier = document.getElementById('intake-tier');
    if (tier && typeof d.tierIdx === 'number' && tier.options.length) {
      tier.selectedIndex = Math.min(Math.max(0, d.tierIdx), tier.options.length - 1);
    }
    if (d.vertical !== undefined) setv('industry-gate', d.vertical);
    if (d.techCount !== undefined) setv('tech-count', d.techCount);
    if (d.stack !== undefined) setv('current-software', d.stack);
    if (d.stackOther !== undefined) setv('stack-details', d.stackOther);
    if (d.notes !== undefined) setv('optional-notes', d.notes);
    if (d.checkboxes) {
      INTAKE_CB_IDS.forEach((id) => {
        const el = document.getElementById(id);
        if (el && d.checkboxes[id] != null) el.checked = d.checkboxes[id];
      });
    }
    if (d.radios) {
      INTAKE_RADIO_NAMES.forEach((n) => {
        const v = d.radios[n];
        if (v) {
          const r = document.querySelector(`input[name="${n}"][value="${v}"]`);
          if (r) r.checked = true;
        }
      });
    }
    intakeRefreshTapVisuals();
    updateIntakeStackOtherWrap();
    onIntakeVerticalChange();
  } catch (_) {
    intakeRefreshTapVisuals();
  }
}

function initIntakeTapHandlers() {
  document.querySelectorAll('[data-intake-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.intakeToggle;
      const el = document.getElementById(id);
      if (!el) return;
      el.checked = !el.checked;
      intakeRefreshTapVisuals();
      saveIntakeDraft();
    });
  });
  document.querySelectorAll('[data-intake-radio]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const name = btn.dataset.intakeRadio;
      const val = btn.dataset.intakeRadioValue;
      const r = document.querySelector(`input[name="${name}"][value="${val}"]`);
      if (r) {
        r.checked = true;
        intakeRefreshTapVisuals();
        saveIntakeDraft();
      }
    });
  });
}

function onIntakeVerticalChange() {
  const v = document.getElementById('industry-gate')?.value;
  document.getElementById('intake-founder-flag')?.classList.toggle('show', v === 'other-review');
}

function isLoggedIn() {
  const t = parseInt(localStorage.getItem(LS_LOGIN_UNTIL) || '0', 10);
  return t > Date.now();
}

async function restoreSupabaseSessionUi() {
  const sb = getSupabaseClient();
  const gate = document.getElementById('login-gate');
  if (!sb || !gate) return;
  if (__dfPasswordRecoveryActive) return;
  const { data, error } = await sb.auth.getSession();
  if (error || !data.session) return;
  gate.hidden = true;
  const em = data.session.user?.email;
  if (em) localStorage.setItem(LS_PARTNER_EMAIL, em);
  setPartnerHeaderLabel();
  localStorage.setItem(LS_LOGIN_UNTIL, String(Date.now() + 24 * 60 * 60 * 1000));
}

function goToHomeAfterLogin() {
  go('home');
  try {
    if (typeof history !== 'undefined' && history.replaceState) {
      history.replaceState(null, '', location.pathname + location.search);
    } else if (typeof location !== 'undefined') {
      location.hash = '';
    }
  } catch {
    if (typeof location !== 'undefined') location.hash = '';
  }
  window.scrollTo(0, 0);
}

function setLoginAuthError(visible, message) {
  const el = document.getElementById('login-auth-error');
  if (!el) return;
  if (visible && message) {
    el.textContent = message;
    el.hidden = false;
  } else {
    el.textContent = '';
    el.hidden = true;
  }
}

function getPartnerDisplayEmail() {
  return localStorage.getItem(LS_PARTNER_EMAIL) || 'Partner';
}

function getPartnerHeaderText() {
  const display = (localStorage.getItem(LS_DISPLAY_NAME) || '').trim();
  if (display) return display;
  return getPartnerDisplayEmail();
}

function setPartnerHeaderLabel() {
  const el = document.getElementById('partner-name');
  if (el) el.textContent = getPartnerHeaderText();
}

function closePartnerMenu() {
  const menu = document.getElementById('partner-menu');
  const trigger = document.getElementById('partner-menu-trigger');
  if (menu) menu.hidden = true;
  if (trigger) trigger.setAttribute('aria-expanded', 'false');
}

function openPartnerMenu() {
  const menu = document.getElementById('partner-menu');
  const trigger = document.getElementById('partner-menu-trigger');
  if (menu) menu.hidden = false;
  if (trigger) trigger.setAttribute('aria-expanded', 'true');
}

function clearPartnerAuthUrlFragments() {
  try {
    if (typeof history !== 'undefined' && history.replaceState && typeof location !== 'undefined') {
      history.replaceState(null, '', location.pathname + location.search);
    } else if (typeof location !== 'undefined') {
      location.hash = '';
    }
  } catch {
    if (typeof location !== 'undefined') location.hash = '';
  }
}

function showPasswordRecoveryUi() {
  __dfPasswordRecoveryActive = true;
  const gate = document.getElementById('login-gate');
  const standard = document.getElementById('login-standard-section');
  const reset = document.getElementById('reset-password-section');
  if (gate) {
    gate.hidden = false;
    gate.setAttribute('aria-labelledby', 'reset-password-title');
  }
  if (standard) standard.hidden = true;
  if (reset) {
    reset.removeAttribute('hidden');
    reset.hidden = false;
  }
  const inp = document.getElementById('reset-password-new');
  if (inp) inp.value = '';
}

function hidePasswordRecoveryUi() {
  __dfPasswordRecoveryActive = false;
  const gate = document.getElementById('login-gate');
  const standard = document.getElementById('login-standard-section');
  const reset = document.getElementById('reset-password-section');
  if (gate) gate.setAttribute('aria-labelledby', 'login-title');
  if (standard) standard.hidden = false;
  if (reset) {
    reset.hidden = true;
    reset.setAttribute('hidden', '');
  }
}

function initPasswordRecoveryAuthListener() {
  const sb = getSupabaseClient();
  if (!sb || typeof sb.auth.onAuthStateChange !== 'function') return;
  sb.auth.onAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY') {
      showPasswordRecoveryUi();
    }
  });
}

function probePasswordRecoveryFromUrl() {
  if (typeof window === 'undefined' || !window.location.hash) return;
  if (window.location.hash.includes('type=recovery')) {
    showPasswordRecoveryUi();
  }
}

function initResetPasswordSaveButton() {
  document.getElementById('reset-password-save')?.addEventListener('click', async () => {
    const sb = getSupabaseClient();
    if (!sb) return;
    const newPassword = document.getElementById('reset-password-new')?.value || '';
    if (newPassword.length < 6) {
      showToast('Password must be at least 6 characters', false);
      return;
    }
    const { error } = await sb.auth.updateUser({ password: newPassword });
    if (error) {
      showToast(error.message || 'Could not update password', false);
      return;
    }
    showToast('VAULT ACCESS RESTORED', true);
    hidePasswordRecoveryUi();
    clearPartnerAuthUrlFragments();
    const { data } = await sb.auth.getSession();
    if (data?.session?.user?.email) {
      localStorage.setItem(LS_PARTNER_EMAIL, data.session.user.email);
      setPartnerHeaderLabel();
    }
    localStorage.setItem(LS_LOGIN_UNTIL, String(Date.now() + 24 * 60 * 60 * 1000));
    const gate = document.getElementById('login-gate');
    if (gate) gate.hidden = true;
    goToHomeAfterLogin();
  });
}

async function partnerLogout() {
  closePartnerMenu();
  const sb = getSupabaseClient();
  if (sb) {
    try {
      await sb.auth.signOut();
    } catch {
      /* ignore */
    }
  }
  localStorage.removeItem(LS_LOGIN_UNTIL);
  hidePasswordRecoveryUi();
  const gate = document.getElementById('login-gate');
  if (gate) gate.hidden = false;
  showToast('Signed out', true);
}

function initPartnerAccountMenu() {
  const wrap = document.getElementById('partner-menu-wrap');
  const trigger = document.getElementById('partner-menu-trigger');
  const menu = document.getElementById('partner-menu');
  if (!wrap || !trigger || !menu) return;
  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    if (menu.hidden) openPartnerMenu();
    else closePartnerMenu();
  });
  menu.querySelectorAll('[data-partner-action]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const act = btn.getAttribute('data-partner-action');
      closePartnerMenu();
      if (act === 'display-name') {
        const cur = (localStorage.getItem(LS_DISPLAY_NAME) || '').trim() || getPartnerHeaderText();
        const n = prompt('Display name (shown in header):', cur);
        if (n != null) {
          const t = n.trim();
          if (t) {
            localStorage.setItem(LS_DISPLAY_NAME, t);
            setPartnerHeaderLabel();
            showToast('Display name saved', true);
          } else {
            localStorage.removeItem(LS_DISPLAY_NAME);
            setPartnerHeaderLabel();
            showToast('Using account email in header', true);
          }
        }
      } else if (act === 'logout') {
        void partnerLogout();
      }
    });
  });
  document.addEventListener('click', () => {
    if (!menu.hidden) closePartnerMenu();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !menu.hidden) closePartnerMenu();
  });
}
function initLoginGate() {
  const gate = document.getElementById('login-gate');
  const btn = document.getElementById('login-btn');
  const tsEl = document.getElementById('login-ack-ts');
  if (!gate || !btn) return;
  const sb = getSupabaseClient();
  if (!sb && isLoggedIn()) {
    gate.hidden = true;
  }
  btn.addEventListener('click', async () => {
    setLoginAuthError(false);
    const email = document.getElementById('login-email')?.value.trim() || '';
    const pass = document.getElementById('login-pass')?.value || '';
    const ack = document.getElementById('login-ack-partner')?.checked;
    if (!ack || pass.length < 6 || !email.includes('@')) {
      showToast('Partner email, password (6+ characters), and attestation required');
      return;
    }
    const client = getSupabaseClient();
    if (client) {
      btn.disabled = true;
      const { data, error } = await client.auth.signInWithPassword({ email, password: pass });
      btn.disabled = false;
      if (error || !data.session) {
        setLoginAuthError(true, 'Credential Verification Failed.');
        showToast('Credential Verification Failed.');
        return;
      }
      if (tsEl) {
        tsEl.textContent = 'Attested (local time): ' + new Date().toLocaleString();
        tsEl.classList.add('show');
      }
      localStorage.setItem(LS_LOGIN_UNTIL, String(Date.now() + 24 * 60 * 60 * 1000));
      const em = data.user?.email || email;
      localStorage.setItem(LS_PARTNER_EMAIL, em);
      setPartnerHeaderLabel();
      gate.hidden = true;
      showToast('Signed in', true);
      goToHomeAfterLogin();
      return;
    }
    if (tsEl) {
      tsEl.textContent = 'Attested (local time): ' + new Date().toLocaleString();
      tsEl.classList.add('show');
    }
    localStorage.setItem(LS_LOGIN_UNTIL, String(Date.now() + 24 * 60 * 60 * 1000));
    localStorage.setItem(LS_PARTNER_EMAIL, email);
    setPartnerHeaderLabel();
    gate.hidden = true;
    showToast('Partner session active (24h)', true);
    goToHomeAfterLogin();
  });
}

function resetIntakeFormAfterSuccess() {
  const form = document.getElementById('intake-handoff-form');
  form?.reset();
  const ackScope = document.getElementById('agreement-checkbox');
  if (ackScope) ackScope.checked = false;
  const stampEl = document.getElementById('intake-ack-stamp');
  if (stampEl) {
    stampEl.textContent = '';
    stampEl.classList.remove('show');
  }
  document.getElementById('intake-err')?.classList.remove('show');
  const hi = document.querySelector('input[name=intake-literacy][value=high]');
  const ia = document.querySelector('input[name=intake-internet][value=always]');
  if (hi) hi.checked = true;
  if (ia) ia.checked = true;
  saveLeakState({});
  renderLeakFrictionGrid();
  localStorage.removeItem(LS_INTAKE_DRAFT);
  updateIntakeStackOtherWrap();
  updateIntakeFrictionHint();
  onIntakeVerticalChange();
  intakeRefreshTapVisuals();
}

function getIntakeStrategicTapValue(radioGroupName) {
  const onBtn = document.querySelector(
    `.intake-tap-btn.is-on[data-intake-radio="${radioGroupName}"]`
  );
  if (onBtn && onBtn.dataset.intakeRadioValue) return onBtn.dataset.intakeRadioValue;
  return document.querySelector(`input[name="${radioGroupName}"]:checked`)?.value ?? null;
}

/** DOM truth: all `.leak-tile.is-on` under the intake form (friction keys + literacy/internet taps). */
function gatherSelectedLeaksFromDom() {
  const form = document.getElementById('intake-handoff-form');
  if (!form) return [];
  const out = [];
  try {
    form.querySelectorAll('.leak-tile.is-on').forEach((el) => {
      if (!el || !el.dataset) return;
      const leak = el.dataset.leak;
      const ir = el.dataset.intakeRadio;
      const irv = el.dataset.intakeRadioValue;
      if (leak) out.push(String(leak));
      else if (ir != null && ir !== '' && irv != null && irv !== '') {
        out.push(`${String(ir)}:${String(irv)}`);
      }
    });
  } catch (e) {
    console.warn('[DF Partner] gatherSelectedLeaksFromDom', e);
  }
  return out;
}

async function executeIntakeHandoff() {
  const form = document.getElementById('intake-handoff-form');
  const err = document.getElementById('intake-err');
  const stampEl = document.getElementById('intake-ack-stamp');
  const agreementEl = document.getElementById('agreement-checkbox');
  const agreementOk = !!(agreementEl && agreementEl.checked === true);
  if (!agreementOk) {
    alert('Legal Breach: Agreement Required');
    return;
  }
  if (form && !form.checkValidity()) {
    form.reportValidity();
    err?.classList.remove('show');
    return;
  }
  err?.classList.remove('show');
  const primaryContact = (document.getElementById('intake-name')?.value ?? '').trim();
  const contactEmail = (document.getElementById('intake-em')?.value ?? '').trim();
  if (!primaryContact || !contactEmail) {
    showToast('INTAKE FAILED: CONTACT DATA REQUIRED', false);
    return;
  }
  const tierRaw = (document.getElementById('intake-tier')?.value ?? '').trim();
  const targetTier = tierRaw || 'Core';
  const iso = new Date().toISOString();
  if (stampEl) {
    stampEl.textContent = 'Attestation timestamp (UTC): ' + iso;
    stampEl.classList.add('show');
  }
  const stackKey = document.getElementById('current-software')?.value ?? '';
  const vertical = document.getElementById('industry-gate')?.value ?? '';
  const clientName = (document.getElementById('intake-co')?.value ?? '').trim();
  const dealRaw = document.getElementById('intake-deal-value')?.value;
  const dealValueSanitized = String(dealRaw ?? '').replace(/[^0-9.]/g, '');
  const dealValueNum = Number(dealValueSanitized);
  const techLiteracy = getIntakeStrategicTapValue('intake-literacy');
  const internetStatus = getIntakeStrategicTapValue('intake-internet');
  const softwareStackDetails = (document.getElementById('stack-details')?.value ?? '').trim();
  const optionalNotes = (document.getElementById('optional-notes')?.value ?? '').trim();
  const selectedLeaks = gatherSelectedLeaksFromDom();
  const payload = {
    company: clientName,
    dealValue: Number.isFinite(dealValueNum) ? dealValueNum : null,
    contact: primaryContact,
    email: contactEmail,
    tier: targetTier,
    notes: optionalNotes,
    leakingFriction: loadLeakState(),
    strategicGates: {
      vertical,
      founderReviewRequired: vertical === 'other-review',
      gapMatrix: {
        missingPostVisitSummaries: false,
        noBrandedCloseoutPdfs: false,
        photoSignatureGaps: false
      },
      technical: {
        techCountBand: document.getElementById('tech-count')?.value,
        currentSoftware: stackKey,
        competitorFrictionIndexNote: stackKey ? INTAKE_FRICTION_INDEX[stackKey] || '' : '',
        fieldLiteracy: techLiteracy,
        internetAccessibility: internetStatus,
        otherStackNote:
          stackKey === 'other-stack' ? softwareStackDetails : ''
      }
    },
    stagingStorage: 'local',
    attestedAt: iso
  };
  try {
    const prev = JSON.parse(localStorage.getItem('pp_intake_log') || '[]');
    prev.push(payload);
    localStorage.setItem('pp_intake_log', JSON.stringify(prev));
  } catch {
    localStorage.setItem('pp_intake_log', JSON.stringify([payload]));
  }
  const rt = readPartnerRuntimeConfig();
  if (rt.enableSupabaseIntake) void syncIntakeHandoffToSupabase(payload, rt);

  const sb = getSupabaseClient();
  if (sb) {
    if (!Number.isFinite(dealValueNum)) {
      alert('Deal value must be a valid number.');
      return;
    }
    const session = await ensurePartnerAuthSession(sb);
    if (!session) {
      const gate = document.getElementById('login-gate');
      if (gate) gate.hidden = false;
      localStorage.removeItem(LS_LOGIN_UNTIL);
      alert(
        'Sign in with your partner Supabase account to submit intakes. Row-level security requires an active authenticated session.'
      );
      return;
    }
    /* Do not send partner_id — DB default / trigger uses auth.uid() */
    const masterRow = {
      client_name: clientName,
      deal_value: dealValueNum,
      primary_contact: primaryContact,
      contact_email: contactEmail,
      target_tier: targetTier,
      selected_leaks: selectedLeaks,
      industry_vertical: vertical || null,
      tech_count: document.getElementById('tech-count')?.value ?? null,
      current_software: stackKey || null,
      software_stack_details: softwareStackDetails || null,
      tech_literacy: techLiteracy,
      internet_status: internetStatus,
      optional_notes: optionalNotes || null,
      agreement_confirmed: true
    };
    const payload = masterRow;
    /* If SENDING appears but Network has no request to Supabase REST, window.supabase / createClient failed or sb is stale. */
    console.log('SENDING TO SUPABASE:', payload);
    /* Avoid .select() after insert — without a SELECT RLS policy, PostgREST fails the whole request even when the row inserts. */
    const { data, error } = await sb.from(PARTNER_INTAKES_TABLE).insert([payload]);
    console.log('SUPABASE RESPONSE:', { data, error });
    if (error) {
      console.error('VAULT REJECTION:', error);
      alert('Vault Error: ' + (error.message || String(error)));
      return;
    }
    showToast('DEAL SECURED', true);
    resetIntakeFormAfterSuccess();
    return;
  }

  console.warn('[DF Partner] Supabase client unavailable — partner_intakes not updated (check host + keys).');
  showToast('Saved locally only — Supabase not connected', false);
}

let __intakeHandshakeInFlight = false;
async function intakeHandoffKillSwitch(e) {
  e.preventDefault();
  console.log('SUBMIT CLICKED');
  if (__intakeHandshakeInFlight) return;
  __intakeHandshakeInFlight = true;
  try {
    await executeIntakeHandoff();
  } catch (err) {
    console.error('[DF Partner] Intake handoff error', err);
    alert(err && err.message ? err.message : String(err));
  } finally {
    __intakeHandshakeInFlight = false;
  }
}

let ledgerRows = [];
function loadLedger() {
  try {
    const raw = localStorage.getItem(LS_LEDGER);
    if (raw === null) {
      ledgerRows = [
        { name: 'Demo — Acme HVAC', mrr: 697, share: 139.4, live: daysAgoIso(45) },
        { name: 'Demo — Harbor Plumbing', mrr: 697, share: 139.4, live: daysAgoIso(10) }
      ];
    } else {
      ledgerRows = JSON.parse(raw);
      if (!Array.isArray(ledgerRows)) ledgerRows = [];
    }
  } catch {
    ledgerRows = [];
  }
  renderLedger();
}
function daysAgoIso(d) {
  const x = new Date();
  x.setDate(x.getDate() - d);
  return x.toISOString().slice(0, 10);
}
function holdStatus(goLiveIso) {
  const live = new Date(goLiveIso + 'T12:00:00');
  const end = new Date(live);
  end.setDate(end.getDate() + 31);
  const now = new Date();
  if (now < end) {
    const days = Math.ceil((end - now) / 86400000);
    return { cls: 'in-hold', text: 'In hold · ~' + days + ' d left' };
  }
  return { cls: 'released', text: 'Released' };
}
function renderLedger() {
  const tb = document.getElementById('ledger-body');
  if (!tb) return;
  tb.innerHTML = ledgerRows.map((r, i) => {
    const st = holdStatus(r.live);
    return `<tr>
      <td data-label="Client">${escapeHtml(r.name)} <button type="button" class="res-link" style="margin-left:6px;padding:4px 8px;font-size:0.6rem" onclick="ledgerDel(${i})">×</button></td>
      <td data-label="Tier MRR ($)">$${Number(r.mrr).toFixed(0)}</td>
      <td data-label="Your est. share/mo">$${Number(r.share).toFixed(2)}</td>
      <td data-label="Go-live">${escapeHtml(r.live)}</td>
      <td data-label="Setup hold (31d)"><span class="hold-pill ${st.cls}">${st.text}</span></td>
    </tr>`;
  }).join('');
}
function ledgerAddRow() {
  const name = document.getElementById('led-name')?.value.trim();
  if (!name) {
    showToast('Client label required');
    return;
  }
  const mrr = Math.max(0, parseFloat(document.getElementById('led-mrr')?.value || '0'));
  const live = document.getElementById('led-live')?.value || new Date().toISOString().slice(0, 10);
  const share = mrr * 0.2;
  ledgerRows.push({ name, mrr, share, live });
  localStorage.setItem(LS_LEDGER, JSON.stringify(ledgerRows));
  renderLedger();
  document.getElementById('led-name').value = '';
  showToast('Ledger updated', true);
}
function ledgerDel(i) {
  ledgerRows.splice(i, 1);
  localStorage.setItem(LS_LEDGER, JSON.stringify(ledgerRows));
  renderLedger();
}

function buildMemo() {
  const acc = document.getElementById('memo-acc')?.value.trim() || '[Account]';
  const path = document.getElementById('memo-path')?.value.trim() || '[Threshold path]';
  const terms = document.getElementById('memo-terms')?.value.trim() || '[Internal terms]';
  const pre = document.getElementById('memo-out');
  if (!pre) return;
  pre.style.display = 'block';
  pre.textContent =
`DRIFTFORGE — ENTERPRISE DEAL MEMO (DRAFT)
Account: ${acc}
Threshold / path: ${path}
Commercial summary (internal): ${terms}

Attestation: Pricing was not shown to the client prior to this memo route.
Enterprise MRR threshold: $1,500/mo billed (V11.3 §2–3).
Partner: ${getPartnerHeaderText()}
Prepared: ${new Date().toISOString()}

Signatures: Partner _________________  DRIFTFORGE _________________
`;
}

function downloadStub(kind, filename) {
  const bodies = {
    w9: 'W-9 checklist (stub)\n\n1) Legal name matches banking.\n2) Tax classification ticked.\n3) Send executed W-9 to partners@driftforgesystems.com.\n',
    agreement: 'Partner agreement outline (stub)\n\n· Territory / non-exclusivity sections\n· Revenue share and 31-day setup hold\n· Fulfillment handoff definition\nRequest full PDF from partners@driftforgesystems.com\n',
    memo: 'Deal memo shell (stub)\n\nAccount:\nThreshold rationale:\nApproved tiers:\nSign-off block:\n'
  };
  const blob = new Blob([bodies[kind] || bodies.w9], { type: 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
  showToast('Download started', true);
}

function runScaleTracker() {
  const n = Math.max(0, parseInt(document.getElementById('scale-clients')?.value || '0', 10));
  const fill = document.getElementById('scale-fill');
  const stat = document.getElementById('scale-status');
  let pct = (n / 16) * 50;
  if (n >= 16) {
    pct = 100;
  } else if (n >= 6) {
    pct = 50 + ((n - 6) / 10) * 50;
  } else if (n >= 1) {
    pct = (n / 5) * 50;
  }
  if (fill) fill.style.width = Math.min(100, Math.max(4, pct)) + '%';
  if (stat) {
    stat.textContent =
      n <= 5
        ? 'Provisional (1–5): 20% setup share — ' + Math.max(0, 6 - n) + ' more active to Franchise (30%).'
        : n <= 15
          ? 'Franchise (6–15): 30% setup — ' + Math.max(0, 16 - n) + ' more to Elite (35%).'
          : 'Elite (16+): 35% setup share on qualifying deals.';
  }
  const p1 = document.getElementById('phase-card-prov');
  const p2 = document.getElementById('phase-card-fran');
  const p3 = document.getElementById('phase-card-elite');
  [p1, p2, p3].forEach((p) => p && p.classList.remove('is-active'));
  if (n <= 5) p1?.classList.add('is-active');
  else if (n <= 15) p2?.classList.add('is-active');
  else p3?.classList.add('is-active');
}

function runRetirement() {
  const cur = Math.max(0, parseFloat(document.getElementById('ret-cur')?.value || '0'));
  const add = Math.max(0, parseFloat(document.getElementById('ret-add')?.value || '0'));
  const yrs = Math.max(1, parseInt(document.getElementById('ret-yrs')?.value || '20', 10));
  const rate = Math.max(0, parseFloat(document.getElementById('ret-rate')?.value || '7') / 100);
  const m = yrs * 12;
  const rm = rate / 12;
  let fv = cur * Math.pow(1 + rm, m);
  if (rm > 0) fv += add * ((Math.pow(1 + rm, m) - 1) / rm);
  else fv += add * m;
  const el = document.getElementById('ret-out');
  if (el) {
    el.innerHTML =
      '<strong>Illustrative balance at retirement:</strong> <span class="calc-big">$' +
      Math.round(fv).toLocaleString() +
      '</span><br>Assumes constant nominal return and monthly adds — not advice.';
  }
}

function runLegacy() {
  const mo = Math.max(0, parseFloat(document.getElementById('leg-month')?.value || '0'));
  const yrs = Math.max(1, parseInt(document.getElementById('leg-yrs')?.value || '25', 10));
  const disc = Math.max(0.01, parseFloat(document.getElementById('leg-disc')?.value || '8') / 100);
  const months = yrs * 12;
  const rm = disc / 12;
  let pv = 0;
  for (let i = 1; i <= months; i++) pv += mo / Math.pow(1 + rm, i);
  const el = document.getElementById('leg-out');
  if (el) {
    el.innerHTML =
      '<strong>Present value of modeled residual stream:</strong> <span class="calc-big">$' +
      Math.round(pv).toLocaleString() +
      '</span><br>Simplified PV of level monthly cash flows at your discount rate — estate/succession lens only.';
  }
}

let briefItems = [];
function loadBrief() {
  try {
    briefItems = JSON.parse(localStorage.getItem(LS_BRIEF) || '[]');
  } catch {
    briefItems = [];
  }
  renderBriefQueue();
}
function briefAdd() {
  const vert = document.getElementById('brief-vert')?.value || 'General';
  const body = document.getElementById('brief-body')?.value.trim();
  if (!body) {
    showToast('Describe the logic leak');
    return;
  }
  briefItems.unshift({
    vert,
    body,
    at: new Date().toISOString()
  });
  localStorage.setItem(LS_BRIEF, JSON.stringify(briefItems));
  document.getElementById('brief-body').value = '';
  renderBriefQueue();
  showToast('Brief saved locally', true);
}
function renderBriefQueue() {
  const el = document.getElementById('brief-queue');
  if (!el) return;
  el.innerHTML =
    briefItems.length === 0
      ? '<p style="color:var(--text3);font-size:0.88rem">No briefs yet.</p>'
      : briefItems
          .map(
            (b, i) =>
              `<div class="brief-item"><div class="meta">${escapeHtml(b.vert)} · ${escapeHtml(b.at)}</div><div>${escapeHtml(b.body)}</div><button type="button" class="res-link" style="margin-top:8px" onclick="briefDel(${i})">Remove</button></div>`
          )
          .join('');
}
function briefDel(i) {
  briefItems.splice(i, 1);
  localStorage.setItem(LS_BRIEF, JSON.stringify(briefItems));
  renderBriefQueue();
}

const TRAFFIC_CAPTIONS = {
  green: '3 business days — under 50% weekly capacity',
  yellow: 'Up to 5 business days — high demand (50–80%)',
  red: 'Use confirmed go-live date — queue active (>80%)'
};

function cssCapacityGreen() {
  const v = getComputedStyle(document.documentElement).getPropertyValue('--capacity-green').trim();
  return v || '#00D4B4';
}

function hexToRgba(hex, alpha) {
  const m = /^#([0-9a-f]{6})$/i.exec((hex || '').trim());
  if (!m) return `rgba(0,212,180,${alpha})`;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255,
    g = (n >> 8) & 255,
    b = n & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

/**
 * Legacy theme route (GET …/api/v1/partner-portal/theme) — disabled V1.9 so unset/wrong
 * partnerApiBase does not trigger a 404 in the console. Re-enable when the platform serves it.
 */
async function loadPartnerPortalTheme() {
  return;
  /*
  const base = readPartnerRuntimeConfig().partnerApiBase;
  if (!base || !String(base).trim()) return;
  const url = `${String(base).replace(/\/$/, '')}/api/v1/partner-portal/theme`;
  try {
    const r = await fetch(url, { credentials: 'omit' });
    if (!r.ok) return;
    const j = await r.json();
    const hex = j.capacity_green;
    if (typeof hex === 'string' && /^#[0-9A-Fa-f]{6}$/.test(hex)) {
      document.documentElement.style.setProperty('--capacity-green', hex);
      document.documentElement.style.setProperty('--teal', hex);
    }
  } catch (_) {}
  */
}

function loadLeakState() {
  try {
    return JSON.parse(localStorage.getItem(LS_LEAK_FRICTION) || '{}') || {};
  } catch (_) {
    return {};
  }
}

function saveLeakState(obj) {
  localStorage.setItem(LS_LEAK_FRICTION, JSON.stringify(obj));
}

function toggleLeak(key) {
  const o = loadLeakState();
  o[key] = !o[key];
  saveLeakState(o);
  renderLeakFrictionGrid();
  saveIntakeDraft();
}

function renderLeakFrictionGrid() {
  const root = document.getElementById('intake-leak-grid');
  if (!root) return;
  const o = loadLeakState();
  root.innerHTML = LEAK_ITEMS.map(
    (it) =>
      `<button type="button" class="leak-tile${o[it.key] ? ' is-on' : ''}" data-leak="${it.key}" onclick="toggleLeak('${it.key}')"><span class="leak-name">${_escHtml(it.name)}</span><span class="leak-desc">${_escHtml(it.desc)}</span></button>`
  ).join('');
}

function dfMaskAllPricingNumbers() {
  const locked = !isDemoUnlocked();

  // When locked, hard-mask any visible $ strings outside existing DEMO covers
  // (Pricing table and calc results are already covered, but this closes any stray leaks.)
  document.querySelectorAll('body *:not(script):not(style)').forEach(el => {
    if (!locked) {
      if (el.dataset && el.dataset.dfFullText) el.textContent = el.dataset.dfFullText;
      return;
    }
    if (!el || !el.childNodes || el.childNodes.length !== 1 || el.childNodes[0].nodeType !== Node.TEXT_NODE) return;
    const t = el.textContent;
    if (!t || t.indexOf('$') === -1) return;
    if (!el.dataset.dfFullText) el.dataset.dfFullText = t;
    el.textContent = t.replace(/\$[0-9][0-9,]*(\.[0-9]{1,2})?/g, 'DEMO');
  });
}

function showToast(msg, ok) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  t.style.borderColor = ok ? 'rgba(0,212,180,0.4)' : 'rgba(255,45,107,0.45)';
  setTimeout(() => t.classList.remove('show'), 2200);
}

function go(sec) {
  document.querySelectorAll('.header-nav a').forEach(a => a.classList.toggle('active', a.dataset.section === sec));
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  const el = document.getElementById('sec-' + sec);
  if (el) el.classList.add('active');
  if (sec === 'wealth') {
    runCalc();
    runRetirement();
    runLegacy();
  }
  if (sec === 'support') renderClientBook();
}

document.querySelectorAll('.header-nav a').forEach(a => {
  a.addEventListener('click', e => { e.preventDefault(); go(a.dataset.section); });
});

function setTrafficCaptions(cap) {
  const text = TRAFFIC_CAPTIONS[cap] || TRAFFIC_CAPTIONS.green;
  const capEl = document.getElementById('traffic-caption');
  if (capEl) capEl.textContent = text;
}

function initCapacityReadout() {
  const cap = localStorage.getItem(LS_CAP) || 'green';
  document.querySelectorAll('#capacity-bar .traffic-dot').forEach((el) => {
    const on = el.dataset.cap === cap;
    el.classList.toggle('active', on);
  });
  setTrafficCaptions(cap);
}

function _escHtml(s) {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}

function defaultClientBookRows() {
  return [
    { name: 'Acme HVAC', tier: 'Scale', plan: 'Monthly + setup', clientMrr: '$697', setup: '$1,000', share: '$139.40', goLive: '2026-01-14' },
    { name: 'Harbor Plumbing', tier: 'Scale', plan: 'Monthly + setup', clientMrr: '$697', setup: '$1,000', share: '$139.40', goLive: '2026-02-03' },
    { name: 'Summit Roofing Co.', tier: 'Growth', plan: 'Monthly', clientMrr: '$397', setup: '$500', share: '$79.40', goLive: '2026-02-20' },
    { name: 'Metro Fleet Service (pilot)', tier: 'Commercial', plan: 'Monthly + memo path', clientMrr: '$997', setup: '$1,500', share: '$199.40', goLive: '2026-03-01' }
  ];
}

function loadClientBook() {
  try {
    const raw = localStorage.getItem(LS_CLIENT_BOOK);
    if (raw) return JSON.parse(raw);
  } catch (_) {}
  const d = defaultClientBookRows();
  localStorage.setItem(LS_CLIENT_BOOK, JSON.stringify(d));
  return d;
}

function renderClientBook() {
  const body = document.getElementById('client-book-body');
  if (!body) return;
  const rows = loadClientBook();
  body.innerHTML = rows
    .map(
      (r) =>
        '<tr><td>' +
        _escHtml(r.name) +
        '</td><td>' +
        _escHtml(r.tier) +
        '</td><td>' +
        _escHtml(r.plan) +
        '</td><td>' +
        _escHtml(r.clientMrr) +
        '</td><td>' +
        _escHtml(r.setup) +
        '</td><td>' +
        _escHtml(r.share) +
        '</td><td>' +
        _escHtml(r.goLive) +
        '</td></tr>'
    )
    .join('');
}

function supportResetClientBook() {
  localStorage.removeItem(LS_CLIENT_BOOK);
  renderClientBook();
  showToast('Demo client list reset', true);
}

function phaseRates(n) {
  let setupPct, mrrStd;
  if (n <= 5) { setupPct = 0.20; mrrStd = 0.15; }
  else if (n <= 15) { setupPct = 0.30; mrrStd = 0.18; }
  else { setupPct = 0.35; mrrStd = 0.20; }
  return { setupPct, mrrStd };
}

/** Agreement V11.3 / Bible v1.5: Enterprise MRR threshold $1,500/mo; Enhancement applies only above the floor — base MRR rate on billed MRR up to $1,500, plus 35% on the excess. */
function mrrSharePerClient(clientPrice, setupFee, activeCount, founding) {
  const { setupPct, mrrStd } = phaseRates(activeCount);
  const setup = setupFee * setupPct;
  const ENT_MRR = 1500;
  const baseRate = founding ? 0.20 : mrrStd;
  let mrr;
  if (clientPrice <= ENT_MRR) {
    mrr = clientPrice * baseRate;
  } else {
    mrr = baseRate * ENT_MRR + 0.35 * (clientPrice - ENT_MRR);
  }
  return { mrr, setup, setupPct, mrrPct: founding ? 0.20 : mrrStd };
}

/** Partner MRR share on combined high-profile net billed MRR: base rate on first $1,500/mo + 35% on the remainder (founding 20% base; standard uses phase MRR %). */
function highProfileCombinedMrrShare(combinedBilled, activeCount, founding) {
  const billed = Math.max(0, Number(combinedBilled) || 0);
  const ENT_MRR = 1500;
  const { mrrStd } = phaseRates(activeCount);
  const baseRate = founding ? 0.20 : mrrStd;
  const below = Math.min(billed, ENT_MRR);
  const above = Math.max(0, billed - ENT_MRR);
  return below * baseRate + above * 0.35;
}

function runCalc() {
  const founding = document.getElementById('calc-founding').value === 'founding';
  const phaseN = Math.max(1, parseInt(document.getElementById('calc-phase-entities').value, 10) || 1);
  const listN = Math.max(0, parseInt(document.getElementById('calc-list-spread-entities')?.value, 10) || 0);
  const hpCount = Math.max(0, parseInt(document.getElementById('calc-hp-entities')?.value, 10) || 0);
  const tierSel = document.getElementById('calc-tier');
  const [cp, su] = tierSel.value.split('|').map(Number);
  const hpcEl = document.getElementById('calc-hpc-billed');
  const hpcRaw = (hpcEl && hpcEl.value.trim()) || '';
  const combinedSpend = hpcRaw === '' ? 0 : Math.max(0, parseFloat(hpcRaw) || 0);

  const phaseName = phaseN <= 5 ? 'Provisional (1–5)' : phaseN <= 15 ? 'Franchise (6–15)' : 'Elite (16+)';
  const perStdEntity = mrrSharePerClient(cp, su, phaseN, founding);
  const netStd = listN * cp;
  const shareStd = listN * perStdEntity.mrr;
  const shareHpc = highProfileCombinedMrrShare(combinedSpend, phaseN, founding);

  const tierOpt = tierSel.options[tierSel.selectedIndex];
  const tierRaw = (tierOpt && tierOpt.textContent) || 'List tier';
  const tierShort = tierRaw.split('—')[0].trim();
  const strategyStd = 'List spread — ' + tierShort;
  const esc = _escHtml;

  let logicStd;
  if (founding) {
    logicStd =
      '20% × $' +
      cp +
      '/mo × ' +
      listN +
      ' list-tier entit' +
      (listN === 1 ? 'y' : 'ies') +
      ' (founding; net billed below Enterprise threshold per entity).';
  } else {
    logicStd =
      (perStdEntity.mrrPct * 100).toFixed(0) +
      '% × $' +
      cp +
      '/mo × ' +
      listN +
      ' entities (standard tier MRR on net billed; phase from book size).';
  }

  const aboveFloor = Math.max(0, combinedSpend - 1500);
  const basePctLabel = founding ? '20%' : (perStdEntity.mrrPct * 100).toFixed(0) + '%';
  let logicHpc;
  if (combinedSpend <= 0) {
    logicHpc = 'Enter combined high-profile net billed MRR — share uses base rate on the first $1,500/mo + 35% on any excess (memo path).';
  } else if (combinedSpend <= 1500) {
    logicHpc =
      basePctLabel +
      ' of $' +
      combinedSpend.toLocaleString() +
      '/mo combined net billed — no MRR Enhancement slice on MRR until combined billed exceeds $1,500/mo.';
  } else {
    logicHpc =
      basePctLabel +
      ' on first $1,500/mo + 35% on $' +
      aboveFloor.toLocaleString() +
      '/mo above the floor — $' +
      combinedSpend.toLocaleString() +
      '/mo combined across ' +
      hpCount +
      ' high-profile entit' +
      (hpCount === 1 ? 'y' : 'ies') +
      ' (memo-qualified).';
  }

  document.getElementById('calc-results').innerHTML =
    `<strong>Focus: net billed MRR per billing entity</strong> — phase (Provisional / Franchise / Elite) comes from <strong>total entities on your book</strong>, not from the comparison rows below.<br><br>` +
    `<strong>Book phase:</strong> ${phaseName} · <strong>${phaseN}</strong> billing entities on file<br>` +
    `<strong>Setup % (phase):</strong> ${(perStdEntity.setupPct * 100).toFixed(0)}% on qualifying setup (after 31-day hold)<br>` +
    `<strong>Enterprise MRR Enhancement:</strong> On combined memo-qualified high-profile MRR, partner share is <strong>${founding ? '20%' : 'phase base %'}</strong> on billed MRR <strong>up to $1,500/mo</strong> plus <strong>35%</strong> on MRR <strong>above $1,500/mo</strong> (V11.3 / Bible).<br><br>` +
    `<strong>List-tier spread:</strong> ${listN} entit${listN === 1 ? 'y' : 'ies'} × $${cp}/mo = <strong>$${netStd.toLocaleString()}/mo</strong> net billed → ~<strong>$${shareStd.toFixed(2)}/mo</strong> your MRR share.<br>` +
    `<strong>High-profile (combined):</strong> <strong>$${combinedSpend.toLocaleString()}/mo</strong> combined net billed${hpCount ? ` · ${hpCount} entit${hpCount === 1 ? 'y' : 'ies'}` : ''} → ~<strong>$${shareHpc.toFixed(2)}/mo</strong> your MRR share (<strong>High-profile share / mo</strong> in the snapshot).`;

  document.getElementById('calc-stats').innerHTML =
    `<div class="stat-box"><div class="stat-val">${phaseN}</div><div class="stat-lbl">Phase · book entities</div></div>` +
    `<div class="stat-box"><div class="stat-val">$${netStd.toLocaleString()}</div><div class="stat-lbl">List spread net billed / mo</div></div>` +
    `<div class="stat-box"><div class="stat-val">$${shareStd.toFixed(2)}</div><div class="stat-lbl">List spread share / mo</div></div>` +
    `<div class="stat-box"><div class="stat-val">$${shareHpc.toFixed(2)}</div><div class="stat-lbl">High-profile share / mo</div></div>`;

  const hpcBody = document.getElementById('hpc-compare-body');
  if (hpcBody) {
    hpcBody.innerHTML =
      '<tr>' +
      '<td data-label="Strategy">' +
      esc(strategyStd) +
      '</td>' +
      '<td data-label="Billing entities">' +
      listN +
      '</td>' +
      '<td data-label="Net billed (client MRR)">$' +
      netStd.toLocaleString() +
      '/mo</td>' +
      '<td data-label="Est. your MRR share"><strong>$' +
      shareStd.toFixed(2) +
      '/mo</strong></td>' +
      '<td data-label="Logic (summary)">' +
      esc(logicStd) +
      '</td></tr>' +
      '<tr class="row-hpc">' +
      '<td data-label="Strategy">' +
      esc('Enterprise high-profile (combined memo path)') +
      '</td>' +
      '<td data-label="Billing entities">' +
      hpCount +
      '</td>' +
      '<td data-label="Net billed (client MRR)">$' +
      combinedSpend.toLocaleString() +
      '/mo</td>' +
      '<td data-label="Est. your MRR share"><strong>$' +
      shareHpc.toFixed(2) +
      '/mo</strong></td>' +
      '<td data-label="Logic (summary)">' +
      esc(logicHpc) +
      '</td></tr>';
  }

  const deltaEl = document.getElementById('hpc-delta-line');
  if (deltaEl) {
    const delta = shareHpc - shareStd;
    if (delta > 0.005) {
      deltaEl.textContent =
        'Delta: the combined high-profile memo path yields about $' +
        delta.toFixed(2) +
        '/mo more estimated MRR share than this list-tier spread ($' +
        shareHpc.toFixed(2) +
        ' vs $' +
        shareStd.toFixed(2) +
        ').';
    } else if (delta < -0.005) {
      deltaEl.textContent =
        'Delta: the list-tier spread yields about $' +
        Math.abs(delta).toFixed(2) +
        '/mo more estimated share than the combined high-profile path — adjust net billed MRR or entity counts to match your pipeline.';
    } else {
      deltaEl.textContent = 'Roughly the same estimated MRR share on these inputs — change combined high-profile MRR or list-tier entity count to see separation.';
    }
  }

  const yNet = netStd * 12;
  const yShareStd = shareStd * 12;
  const yShareHpc = shareHpc * 12;
  const yDelta = yShareHpc - yShareStd;
  const ySnap = document.getElementById('yearly-snapshot');
  if (ySnap) {
    ySnap.innerHTML =
      '<div class="yearly-snapshot-item"><div class="ys-lbl">List spread · client net billed / yr</div><div class="ys-val">$' +
      Math.round(yNet).toLocaleString() +
      '</div></div>' +
      '<div class="yearly-snapshot-item"><div class="ys-lbl">List spread · your MRR share / yr</div><div class="ys-val">$' +
      Math.round(yShareStd).toLocaleString() +
      '</div></div>' +
      '<div class="yearly-snapshot-item"><div class="ys-lbl">High-profile · your MRR share / yr</div><div class="ys-val">$' +
      Math.round(yShareHpc).toLocaleString() +
      '</div></div>' +
      '<div class="yearly-snapshot-item"><div class="ys-lbl">Share delta (high-profile − std) / yr</div><div class="ys-val">' +
      (yDelta >= 0 ? '+' : '') +
      '$' +
      Math.round(yDelta).toLocaleString() +
      '</div></div>';
  }
}

function unlockDemo() {
  localStorage.setItem(LS_DEMO, '1');
  localStorage.setItem(LS_UNLOCK, '1');
  document.getElementById('pricing-lock')?.classList.remove('locked');
  document.getElementById('calc-demo-wrap')?.classList.remove('locked');
  maskTierSelects();
  dfMaskAllPricingNumbers();
  applyEntFieldMask();
  runCalc();
  showToast('DEMO unlocked on this device', true);
}
function maskTierSelects() {
  document.querySelectorAll('#calc-tier option').forEach(o => {
    if (!o.dataset.full) o.dataset.full = o.textContent;
    o.textContent = o.dataset.full;
  });
}

function applyEntFieldMask() {
  const lab = document.getElementById('calc-hpc-label');
  if (lab) lab.textContent = 'Combined high-profile net billed MRR ($/mo, memo path)';
}

function copyEl(id) {
  const t = document.getElementById(id).textContent;
  navigator.clipboard.writeText(t).then(() => showToast('Copied', true));
}

function saveVaultMeet() {
  localStorage.setItem(LS_MEET, document.getElementById('vault-meet').value);
}
function saveVaultFollow() {
  localStorage.setItem(LS_FOLLOW, document.getElementById('vault-follow').value);
}
function loadVaultExtras() {
  const m = document.getElementById('vault-meet');
  const f = document.getElementById('vault-follow');
  if (m) m.value = localStorage.getItem(LS_MEET) || '';
  if (f) f.value = localStorage.getItem(LS_FOLLOW) || '';
}

let rolo = [];
function loadRolo() {
  try { rolo = JSON.parse(localStorage.getItem(LS_ROLO) || '[]'); } catch { rolo = []; }
  renderRolo();
}
function saveRolo() {
  localStorage.setItem(LS_ROLO, JSON.stringify(rolo));
  renderRolo();
}
function renderRolo() {
  const el = document.getElementById('rolo-list');
  el.innerHTML = rolo.map((r, i) => `
    <div class="rolo-item">
      <strong>${escapeHtml(r.name)}</strong> · ${escapeHtml(r.company)}
      <span style="color:var(--text3)">${escapeHtml(r.phone)} ${escapeHtml(r.email)}</span>
      ${r.notes ? `<div style="width:100%;color:var(--text3);font-size:0.82rem">${escapeHtml(r.notes)}</div>` : ''}
      <button type="button" onclick="roloDel(${i})">Remove</button>
    </div>`).join('') || '<p style="color:var(--text3);font-size:0.88rem">No contacts yet.</p>';
}
function escapeHtml(s) {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}
function roloAdd() {
  const name = document.getElementById('ro-name').value.trim();
  if (!name) { showToast('Name required'); return; }
  rolo.push({
    name,
    company: document.getElementById('ro-co').value.trim(),
    phone: document.getElementById('ro-ph').value.trim(),
    email: document.getElementById('ro-em').value.trim(),
    notes: document.getElementById('ro-no').value.trim()
  });
  document.getElementById('ro-name').value = '';
  document.getElementById('ro-co').value = '';
  document.getElementById('ro-ph').value = '';
  document.getElementById('ro-em').value = '';
  document.getElementById('ro-no').value = '';
  saveRolo();
  showToast('Saved locally', true);
}
function roloDel(i) {
  rolo.splice(i, 1);
  saveRolo();
}

function saveVaultGoals() {
  localStorage.setItem(LS_GOAL, document.getElementById('vault-goal').value);
  localStorage.setItem(LS_STRAT, document.getElementById('vault-strat').value);
}
function loadVaultGoals() {
  document.getElementById('vault-goal').value = localStorage.getItem(LS_GOAL) || '';
  document.getElementById('vault-strat').value = localStorage.getItem(LS_STRAT) || '';
}

function exportVaultCsv() {
  let rows;
  try { rows = JSON.parse(localStorage.getItem(LS_ROLO) || '[]'); } catch { rows = []; }
  if (!rows.length) { showToast('Rolodex empty'); return; }
  const header = 'name,company,phone,email,notes';
  const lines = rows.map(r => [r.name, r.company, r.phone, r.email, r.notes].map(f => `"${String(f).replace(/"/g, '""')}"`).join(','));
  const blob = new Blob([header + '\n' + lines.join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'driftforge-vault-rolo.csv';
  a.click();
  URL.revokeObjectURL(a.href);
  showToast('CSV downloaded', true);
}

document.addEventListener('DOMContentLoaded', async () => {
  loadPartnerPortalTheme();
  initPasswordRecoveryAuthListener();
  initResetPasswordSaveButton();
  probePasswordRecoveryFromUrl();
  await restoreSupabaseSessionUi();
  initLoginGate();
  initPartnerAccountMenu();
  setPartnerHeaderLabel();
  initCapacityReadout();
  loadLedger();
  loadBrief();
  initIntakeTapHandlers();
  const intakeFormEl = document.getElementById('intake-handoff-form');
  const intakeSubmitBtn = document.getElementById('intake-submit-btn');
  intakeFormEl?.addEventListener('submit', (ev) => {
    void intakeHandoffKillSwitch(ev);
  });
  intakeSubmitBtn?.addEventListener('click', (ev) => {
    ev.preventDefault();
    void intakeHandoffKillSwitch(ev);
  });
  intakeFormEl?.addEventListener('input', saveIntakeDraft);
  intakeFormEl?.addEventListener('change', (e) => {
    if (e.target && e.target.id === 'current-software') updateIntakeFrictionHint();
    else updateIntakeStackOtherWrap();
    saveIntakeDraft();
  });
  loadIntakeDraft();
  updateIntakeFrictionHint();
  onIntakeVerticalChange();
  runScaleTracker();
  renderLeakFrictionGrid();
  renderClientBook();
  runRetirement();
  runLegacy();
  maskTierSelects();
  dfMaskAllPricingNumbers();
  applyEntFieldMask();
  loadRolo();
  loadVaultGoals();
  loadVaultExtras();
  runCalc();
});

Object.assign(globalThis, {
  go,
  runScaleTracker,
  runCalc,
  runRetirement,
  runLegacy,
  onIntakeVerticalChange,
  ledgerAddRow,
  ledgerDel,
  buildMemo,
  copyEl,
  downloadStub,
  exportVaultCsv,
  roloAdd,
  roloDel,
  saveVaultMeet,
  saveVaultFollow,
  saveVaultGoals,
  briefAdd,
  briefDel,
  supportResetClientBook,
  toggleLeak
});
