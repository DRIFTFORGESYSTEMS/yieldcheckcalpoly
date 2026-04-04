/**
 * Partner portal bundle. Vault (ember accent UI) uses localStorage keys pp_vault_*,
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

/** Email confirm, invite, and password reset links must land on the partner subdomain (Supabase redirect allowlist). */
const PARTNER_AUTH_EMAIL_REDIRECT = 'https://partner.driftforgesystems.com';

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
let __dfInviteSetPasswordActive = false;

function partnerCredentialGateActive() {
  return __dfPasswordRecoveryActive || __dfInviteSetPasswordActive;
}

/** Published list tiers: net billed MRR + setup fee per entity. */
const ECON_TIERS = [
  { key: 'starter', price: 197, setup: 250, label: 'Starter' },
  { key: 'growth', price: 397, setup: 500, label: 'Growth' },
  { key: 'scale', price: 697, setup: 1000, label: 'Scale' },
  { key: 'commercial', price: 997, setup: 1500, label: 'Commercial' }
];

const LS_ECONOMICS_CALC_PREFIX = 'pp_economics_calc_v1_';
const LS_ECONOMICS_DEMO_CLEARED = 'pp_economics_demo_cleared_v1';
const LS_CLIENT_BOOK_PREFIX = 'pp_client_book_v2_';

let __dfActiveEconomicsProfile = 'highprofile';
/** Show "(demo)" on economics figures until the partner edits the Wealth calculator. */
let __dfEconomicsDemoSuffix = true;

/**
 * Supabase: set `partner_profile` on the user to `highprofile` or `standard` (Auth → Users → User Metadata, or via API).
 * All economics demos (home, calculator, support client book) follow the active profile.
 */
const ECONOMICS_PRESETS = {
  highprofile: {
    founding: true,
    counts: { starter: 0, growth: 3, scale: 3, commercial: 2 },
    hpClients: [
      { name: 'Summit Industrial', spend: 2400 },
      { name: 'Harbor Property Group', spend: 1750 }
    ],
    home: {
      scaleMrr: '$697',
      scaleSetup: '$1,000',
      scaleShare: '$139.40',
      scaleMeta: '@ 20% founding',
      entExampleLabel: 'Founding math example',
      entBilled: '$1,800',
      entShare: '$465',
      entBreakdown: '($360 + $105 over-threshold)',
      scaleClients: 12
    }
  },
  standard: {
    founding: false,
    counts: { starter: 1, growth: 2, scale: 3, commercial: 1 },
    hpClients: [{ name: 'Metro Services LLC', spend: 1650 }],
    home: {
      scaleMrr: '$697',
      scaleSetup: '$1,000',
      scaleShare: '$125.46',
      scaleMeta: '@ 18% standard (Franchise phase)',
      entExampleLabel: 'Standard math example',
      entBilled: '$1,800',
      entShare: '$375',
      entBreakdown: '($270 + $105 over-threshold)',
      scaleClients: 9
    }
  }
};

function normalizeEconomicsProfile(v) {
  const s = String(v || '').toLowerCase().trim();
  if (s === 'standard') return 'standard';
  return 'highprofile';
}

function getPartnerEconomicsProfileFromUser(user) {
  if (!user || typeof user !== 'object') return 'highprofile';
  const meta = user.user_metadata || {};
  const raw = user.raw_user_meta_data || {};
  const app = user.app_metadata || {};
  const v =
    meta.partner_profile ??
    meta.partnerProfile ??
    raw.partner_profile ??
    app.partner_profile ??
    app.partnerProfile;
  return normalizeEconomicsProfile(v);
}

function economicsDemoCleared() {
  try {
    return localStorage.getItem(LS_ECONOMICS_DEMO_CLEARED) === '1';
  } catch {
    return false;
  }
}

function clearEconomicsDemoFlag() {
  try {
    localStorage.setItem(LS_ECONOMICS_DEMO_CLEARED, '1');
  } catch (_) {}
  __dfEconomicsDemoSuffix = false;
}

function fmtEconomicsMoney(amount, withDemo) {
  const n = Number(amount) || 0;
  const s =
    '$' +
    n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const demo = withDemo && __dfEconomicsDemoSuffix && !economicsDemoCleared();
  return demo ? s + ' (demo)' : s;
}

function getEconomicsCalcStorageKey() {
  return LS_ECONOMICS_CALC_PREFIX + __dfActiveEconomicsProfile;
}

function getClientBookStorageKey() {
  return LS_CLIENT_BOOK_PREFIX + __dfActiveEconomicsProfile;
}

function loadEconomicsCalcState() {
  try {
    const raw = localStorage.getItem(getEconomicsCalcStorageKey());
    if (raw) return JSON.parse(raw);
  } catch (_) {}
  return null;
}

function saveEconomicsCalcState(state) {
  try {
    localStorage.setItem(getEconomicsCalcStorageKey(), JSON.stringify(state));
  } catch (_) {}
}

function readHpRowsFromDom() {
  const wrap = document.getElementById('calc-hp-rows');
  if (!wrap) return [];
  const rows = wrap.querySelectorAll('.calc-hp-client-row');
  const out = [];
  rows.forEach((row) => {
    const name = row.querySelector('.calc-hp-name')?.value ?? '';
    const spend = row.querySelector('.calc-hp-spend')?.value ?? '';
    out.push({ name: String(name).trim(), spend: String(spend).trim() });
  });
  return out;
}

function renderHpInputRows(clients) {
  const wrap = document.getElementById('calc-hp-rows');
  if (!wrap) return;
  const list = clients && clients.length ? clients : [{ name: '', spend: '' }];
  wrap.textContent = '';
  list.forEach((c, i) => {
    const row = document.createElement('div');
    row.className = 'calc-hp-client-row';
    row.dataset.hpIndex = String(i);
    row.innerHTML = `
      <div class="form-group" style="margin:0">
        <label class="form-label">Client name</label>
        <input type="text" class="form-input calc-hp-name economics-calc-input" placeholder="e.g. Acme Corp" autocomplete="off">
      </div>
      <div class="form-group" style="margin:0">
        <label class="form-label">Net billed ($/mo)</label>
        <input type="number" class="form-input calc-hp-spend economics-calc-input" min="0" step="1" placeholder="0">
      </div>
      <button type="button" class="calc-hp-remove" data-hp-remove="${i}">Remove</button>`;
    row.querySelector('.calc-hp-name').value = c.name || '';
    const sp = row.querySelector('.calc-hp-spend');
    sp.value = c.spend === '' || c.spend == null ? '' : String(c.spend);
    const rm = row.querySelector('.calc-hp-remove');
    if (list.length <= 1) rm.hidden = true;
    wrap.appendChild(row);
  });
}

function persistEconomicsCalcFromDom() {
  const founding = document.getElementById('calc-founding')?.value === 'founding';
  const counts = {};
  ECON_TIERS.forEach((t) => {
    const el = document.getElementById('calc-count-' + t.key);
    counts[t.key] = Math.max(0, parseInt(el?.value, 10) || 0);
  });
  saveEconomicsCalcState({ founding, counts, hpClients: readHpRowsFromDom() });
}

function applyHomeEconomicsDisplay() {
  const preset = ECONOMICS_PRESETS[__dfActiveEconomicsProfile] || ECONOMICS_PRESETS.highprofile;
  const h = preset.home;
  const demo = __dfEconomicsDemoSuffix && !economicsDemoCleared();
  const setTxt = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.textContent = v;
  };
  setTxt('home-scale-mrr', h.scaleMrr);
  setTxt('home-scale-setup', h.scaleSetup);
  setTxt('home-scale-share', h.scaleShare + (demo ? ' (demo)' : ''));
  setTxt('home-scale-meta', h.scaleMeta);
  setTxt('home-ent-example-label', h.entExampleLabel);
  setTxt('home-ent-example-billed', h.entBilled);
  setTxt('home-ent-example-share', h.entShare + (demo ? ' (demo)' : ''));
  setTxt('home-ent-breakdown', h.entBreakdown);
  setTxt('dash-stat-share', h.scaleShare + (demo ? ' (demo)' : ''));
  setTxt('dash-stat-entities', String(h.scaleClients));
  const sc = document.getElementById('scale-clients');
  if (sc && sc.dataset.econProfile !== __dfActiveEconomicsProfile) {
    sc.value = String(h.scaleClients);
    sc.dataset.econProfile = __dfActiveEconomicsProfile;
    runScaleTracker();
  }
}

function applyEconomicsPresetToCalculator(profile, preferSaved) {
  __dfActiveEconomicsProfile = normalizeEconomicsProfile(profile);

  const preset = ECONOMICS_PRESETS[__dfActiveEconomicsProfile] || ECONOMICS_PRESETS.highprofile;
  const saved = preferSaved ? loadEconomicsCalcState() : null;
  const data =
    saved && saved.counts && typeof saved.counts === 'object'
      ? {
          founding:
            typeof saved.founding === 'boolean' ? saved.founding : preset.founding,
          counts: { ...preset.counts, ...saved.counts },
          hpClients:
            Array.isArray(saved.hpClients) && saved.hpClients.length
              ? saved.hpClients.map((c) => ({ name: c.name || '', spend: c.spend != null ? String(c.spend) : '' }))
              : preset.hpClients.map((c) => ({ ...c }))
        }
      : {
          founding: preset.founding,
          counts: { ...preset.counts },
          hpClients: preset.hpClients.map((c) => ({ ...c }))
        };

  const fd = document.getElementById('calc-founding');
  if (fd) fd.value = data.founding ? 'founding' : 'standard';

  ECON_TIERS.forEach((t) => {
    const el = document.getElementById('calc-count-' + t.key);
    if (el) el.value = String(data.counts[t.key] ?? 0);
  });

  renderHpInputRows(data.hpClients);
  applyHomeEconomicsDisplay();
  runCalc();
}

async function syncPartnerEconomicsFromSession(session) {
  const user = session?.user ?? null;
  const p = getPartnerEconomicsProfileFromUser(user);
  const prev = __dfActiveEconomicsProfile;
  __dfActiveEconomicsProfile = p;
  const hpWrap = document.getElementById('calc-hp-rows');
  const needFullApply = prev !== p || !hpWrap || hpWrap.children.length === 0;
  if (needFullApply) {
    applyEconomicsPresetToCalculator(p, true);
  } else {
    applyHomeEconomicsDisplay();
    runCalc();
  }
  renderClientBook();
}

function onEconomicsCalculatorChange(e) {
  if (!e.target.closest('#economics-calculator-card')) return;
  clearEconomicsDemoFlag();
  persistEconomicsCalcFromDom();
  runCalc();
  applyHomeEconomicsDisplay();
}

function initEconomicsCalculatorUi() {
  const sec = document.getElementById('sec-wealth');
  sec?.addEventListener('input', onEconomicsCalculatorChange);
  sec?.addEventListener('change', onEconomicsCalculatorChange);
  document.getElementById('calc-hp-add')?.addEventListener('click', () => {
    clearEconomicsDemoFlag();
    const cur = readHpRowsFromDom();
    cur.push({ name: '', spend: '' });
    renderHpInputRows(cur);
    persistEconomicsCalcFromDom();
    runCalc();
    applyHomeEconomicsDisplay();
  });
  document.getElementById('calc-hp-rows')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-hp-remove]');
    if (!btn) return;
    clearEconomicsDemoFlag();
    const idx = parseInt(btn.dataset.hpRemove, 10);
    const cur = readHpRowsFromDom();
    if (cur.length <= 1) return;
    cur.splice(idx, 1);
    renderHpInputRows(cur);
    persistEconomicsCalcFromDom();
    runCalc();
    applyHomeEconomicsDisplay();
  });
}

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
  if (partnerCredentialGateActive()) return;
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

function partnerAuthUrlFragment() {
  if (typeof location === 'undefined') return '';
  return String(location.hash || '') + String(location.search || '');
}

function partnerAuthUrlIsRecovery() {
  return partnerAuthUrlFragment().includes('type=recovery');
}

/** Invite link in URL; recovery takes precedence if both appear. */
function partnerAuthUrlIsInviteOnly() {
  const f = partnerAuthUrlFragment();
  return f.includes('type=invite') && !f.includes('type=recovery');
}

function showPasswordRecoveryUi() {
  __dfPasswordRecoveryActive = true;
  __dfInviteSetPasswordActive = false;
  const gate = document.getElementById('login-gate');
  const standard = document.getElementById('login-standard-section');
  const vault = document.getElementById('password-recovery-gate');
  const inviteEl = document.getElementById('set-password-gate');
  if (gate) {
    gate.hidden = false;
    gate.setAttribute('aria-labelledby', 'pw-recovery-vault-title');
  }
  if (standard) standard.hidden = true;
  if (inviteEl) {
    inviteEl.hidden = true;
    inviteEl.setAttribute('hidden', '');
  }
  if (vault) {
    vault.removeAttribute('hidden');
    vault.hidden = false;
  }
  const inp = document.getElementById('new-password');
  if (inp) inp.value = '';
}

function showSetPasswordGateUi() {
  __dfInviteSetPasswordActive = true;
  __dfPasswordRecoveryActive = false;
  const gate = document.getElementById('login-gate');
  const standard = document.getElementById('login-standard-section');
  const vault = document.getElementById('password-recovery-gate');
  const inviteEl = document.getElementById('set-password-gate');
  if (gate) {
    gate.hidden = false;
    gate.setAttribute('aria-labelledby', 'set-password-gate-title');
  }
  if (standard) standard.hidden = true;
  if (vault) {
    vault.hidden = true;
    vault.setAttribute('hidden', '');
  }
  if (inviteEl) {
    inviteEl.removeAttribute('hidden');
    inviteEl.hidden = false;
  }
  const a = document.getElementById('set-password-new');
  const b = document.getElementById('set-password-confirm');
  if (a) a.value = '';
  if (b) b.value = '';
}

function hidePasswordRecoveryUi() {
  __dfPasswordRecoveryActive = false;
  __dfInviteSetPasswordActive = false;
  const gate = document.getElementById('login-gate');
  const standard = document.getElementById('login-standard-section');
  const vault = document.getElementById('password-recovery-gate');
  const inviteEl = document.getElementById('set-password-gate');
  if (gate) gate.setAttribute('aria-labelledby', 'login-title');
  if (standard) standard.hidden = false;
  if (vault) {
    vault.hidden = true;
    vault.setAttribute('hidden', '');
  }
  if (inviteEl) {
    inviteEl.hidden = true;
    inviteEl.setAttribute('hidden', '');
  }
  setLoginGateMode('signin');
}

/** When auth session becomes active from URL/email flows while the gate is still up, enter the dashboard. */
function partnerPromoteSessionToDashboard(session) {
  if (!session?.user || partnerCredentialGateActive()) return;
  const gate = document.getElementById('login-gate');
  if (!gate || gate.hidden) return;
  localStorage.setItem(LS_LOGIN_UNTIL, String(Date.now() + 24 * 60 * 60 * 1000));
  const em = session.user.email;
  if (em) localStorage.setItem(LS_PARTNER_EMAIL, em);
  setPartnerHeaderLabel();
  gate.hidden = true;
  showToast('Partner session active', true);
  goToHomeAfterLogin();
}

function setLoginGateMode(mode) {
  const signin = document.getElementById('login-mode-signin');
  const forgot = document.getElementById('login-mode-forgot');
  const gate = document.getElementById('login-gate');
  if (!signin || !forgot) return;
  const m = mode === 'forgot' ? 'forgot' : 'signin';
  signin.hidden = m !== 'signin';
  forgot.hidden = m !== 'forgot';
  const labelledBy = m === 'forgot' ? 'forgot-title' : 'login-title';
  if (gate) gate.setAttribute('aria-labelledby', labelledBy);
}

function initPartnerForgotPassword() {
  document.getElementById('login-show-forgot')?.addEventListener('click', () => {
    setLoginGateMode('forgot');
    const le = document.getElementById('login-email');
    const fe = document.getElementById('forgot-email');
    if (le && fe && le.value) fe.value = le.value.trim();
  });
  document.getElementById('login-back-signin-from-forgot')?.addEventListener('click', () => setLoginGateMode('signin'));

  document.getElementById('forgot-send-btn')?.addEventListener('click', async () => {
    const email = document.getElementById('forgot-email')?.value.trim() || '';
    const msg = document.getElementById('forgot-msg');
    if (!email.includes('@')) {
      showToast('Enter a valid partner email');
      return;
    }
    const sb = getSupabaseClient();
    if (!sb) {
      showToast('Partner auth unavailable');
      return;
    }
    const btn = document.getElementById('forgot-send-btn');
    if (btn) btn.disabled = true;
    const { error } = await sb.auth.resetPasswordForEmail(email, {
      redirectTo: PARTNER_AUTH_EMAIL_REDIRECT
    });
    if (btn) btn.disabled = false;
    if (error) {
      showToast(error.message || 'Could not send reset email');
      return;
    }
    if (msg) {
      msg.textContent = 'If this email is registered, a reset link is on the way.';
      msg.classList.add('show');
    }
    showToast('Reset link sent if account exists', true);
  });
}

function initPasswordRecoveryAuthListener() {
  const sb = getSupabaseClient();
  if (!sb || typeof sb.auth.onAuthStateChange !== 'function') return;
  sb.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') {
      showPasswordRecoveryUi();
      void syncPartnerEconomicsFromSession(session);
      return;
    }
    if (event === 'INVITE') {
      showSetPasswordGateUi();
      void syncPartnerEconomicsFromSession(session);
      return;
    }
    void syncPartnerEconomicsFromSession(session);

    if (session?.user && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION')) {
      if (partnerAuthUrlIsRecovery()) {
        showPasswordRecoveryUi();
        return;
      }
      if (partnerAuthUrlIsInviteOnly()) {
        showSetPasswordGateUi();
        return;
      }
    }

    if (
      session?.user &&
      (event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED')
    ) {
      partnerPromoteSessionToDashboard(session);
    }
  });
}

function probePasswordRecoveryFromUrl() {
  if (typeof window === 'undefined') return;
  const frag = partnerAuthUrlFragment();
  if (!frag) return;
  if (frag.includes('type=recovery')) {
    showPasswordRecoveryUi();
  } else if (partnerAuthUrlIsInviteOnly()) {
    showSetPasswordGateUi();
  }
}

function initSetPasswordGateConfirmButton() {
  document.getElementById('set-password-confirm-btn')?.addEventListener('click', async () => {
    const sb = getSupabaseClient();
    if (!sb) return;
    const newPassword = document.getElementById('set-password-new')?.value || '';
    const confirm = document.getElementById('set-password-confirm')?.value || '';
    if (newPassword.length < 6) {
      showToast('Password must be at least 6 characters', false);
      return;
    }
    if (newPassword !== confirm) {
      showToast('Passwords do not match', false);
      return;
    }
    const btn = document.getElementById('set-password-confirm-btn');
    if (btn) btn.disabled = true;
    const { error } = await sb.auth.updateUser({ password: newPassword });
    if (btn) btn.disabled = false;
    if (error) {
      showToast(error.message || 'Could not update password', false);
      return;
    }
    clearPartnerAuthUrlFragments();
    hidePasswordRecoveryUi();
    const { data } = await sb.auth.getSession();
    if (data?.session?.user?.email) {
      localStorage.setItem(LS_PARTNER_EMAIL, data.session.user.email);
      setPartnerHeaderLabel();
    }
    localStorage.setItem(LS_LOGIN_UNTIL, String(Date.now() + 24 * 60 * 60 * 1000));
    const gate = document.getElementById('login-gate');
    if (gate) gate.hidden = true;
    showToast('CREDENTIALS SECURED: WELCOME TO THE VANGUARD', true);
    goToHomeAfterLogin();
  });
}

function initCredentialHardeningSaveButton() {
  document.getElementById('save-password-btn')?.addEventListener('click', async () => {
    const sb = getSupabaseClient();
    if (!sb) return;
    const newPassword = document.getElementById('new-password')?.value || '';
    if (newPassword.length < 6) {
      showToast('Password must be at least 6 characters', false);
      return;
    }
    const btn = document.getElementById('save-password-btn');
    if (btn) btn.disabled = true;
    const { error } = await sb.auth.updateUser({ password: newPassword });
    if (btn) btn.disabled = false;
    if (error) {
      showToast(error.message || 'Could not update password', false);
      return;
    }
    clearPartnerAuthUrlFragments();
    hidePasswordRecoveryUi();
    const { data } = await sb.auth.getSession();
    if (data?.session?.user?.email) {
      localStorage.setItem(LS_PARTNER_EMAIL, data.session.user.email);
      setPartnerHeaderLabel();
    }
    localStorage.setItem(LS_LOGIN_UNTIL, String(Date.now() + 24 * 60 * 60 * 1000));
    const gate = document.getElementById('login-gate');
    if (gate) gate.hidden = true;
    showToast('CREDENTIALS HARDENED: ACCESS GRANTED', true);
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
  const dashEnt = document.getElementById('dash-stat-entities');
  if (dashEnt) dashEnt.textContent = String(n);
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
  const yrs = Math.max(1, parseInt(document.getElementById('ret-yrs')?.value || '12', 10));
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
  return v || '#4FD1C5';
}

function hexToRgba(hex, alpha) {
  const m = /^#([0-9a-f]{6})$/i.exec((hex || '').trim());
  if (!m) return `rgba(79,209,197,${alpha})`;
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
  t.style.borderColor = ok ? 'rgba(79,209,197,0.45)' : 'rgba(255,45,107,0.45)';
  setTimeout(() => t.classList.remove('show'), 2200);
}

function go(sec) {
  document.querySelectorAll('.portal-nav-btn[data-section]').forEach((el) =>
    el.classList.toggle('active', el.dataset.section === sec)
  );
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  const el = document.getElementById('sec-' + sec);
  if (el) el.classList.add('active');
  if (sec === 'wealth') {
    runCalc();
    runRetirement();
    runLegacy();
  }
  if (sec === 'home') {
    applyHomeEconomicsDisplay();
  }
  if (sec === 'support') renderClientBook();
}

document.querySelectorAll('.portal-nav-btn[data-section]').forEach((el) => {
  el.addEventListener('click', (e) => {
    e.preventDefault();
    go(el.dataset.section);
  });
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
  const dashCap = document.getElementById('dash-stat-capacity');
  if (dashCap) {
    dashCap.textContent = cap.toUpperCase();
    dashCap.className = 'dash-stat-value dash-stat-capacity dash-stat-capacity--' + cap;
  }
}

function _escHtml(s) {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}

function defaultClientBookRows(profile) {
  const p = normalizeEconomicsProfile(profile);
  if (p === 'standard') {
    return [
      {
        name: 'Northwind HVAC (std)',
        tier: 'Scale',
        plan: 'Monthly + setup',
        clientMrr: '$697',
        setup: '$1,000',
        share: '$125.46',
        goLive: '2026-01-14'
      },
      {
        name: 'Lakeside Plumbing (std)',
        tier: 'Scale',
        plan: 'Monthly + setup',
        clientMrr: '$697',
        setup: '$1,000',
        share: '$125.46',
        goLive: '2026-02-03'
      },
      {
        name: 'Pioneer Roofing',
        tier: 'Growth',
        plan: 'Monthly',
        clientMrr: '$397',
        setup: '$500',
        share: '$71.46',
        goLive: '2026-02-20'
      },
      {
        name: 'Capital Fleet (memo)',
        tier: 'Commercial',
        plan: 'Monthly + memo path',
        clientMrr: '$997',
        setup: '$1,500',
        share: '$179.46',
        goLive: '2026-03-01'
      }
    ];
  }
  return [
    { name: 'Acme HVAC', tier: 'Scale', plan: 'Monthly + setup', clientMrr: '$697', setup: '$1,000', share: '$139.40', goLive: '2026-01-14' },
    { name: 'Harbor Plumbing', tier: 'Scale', plan: 'Monthly + setup', clientMrr: '$697', setup: '$1,000', share: '$139.40', goLive: '2026-02-03' },
    { name: 'Summit Roofing Co.', tier: 'Growth', plan: 'Monthly', clientMrr: '$397', setup: '$500', share: '$79.40', goLive: '2026-02-20' },
    { name: 'Metro Fleet Service (pilot)', tier: 'Commercial', plan: 'Monthly + memo path', clientMrr: '$997', setup: '$1,500', share: '$199.40', goLive: '2026-03-01' }
  ];
}

function loadClientBook() {
  const key = getClientBookStorageKey();
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw);
  } catch (_) {}
  const d = defaultClientBookRows(__dfActiveEconomicsProfile);
  try {
    localStorage.setItem(key, JSON.stringify(d));
  } catch (_) {}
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
  localStorage.removeItem(getClientBookStorageKey());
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

/** Per high-profile client: base-rate slice on MRR ≤ $1,500/mo + 35% on MRR above (V11.3). */
function highProfileClientSplits(spend, phaseN, founding) {
  const s = Math.max(0, Number(spend) || 0);
  const ENT_MRR = 1500;
  const { mrrStd } = phaseRates(phaseN);
  const baseRate = founding ? 0.20 : mrrStd;
  const below = Math.min(s, ENT_MRR);
  const above = Math.max(0, s - ENT_MRR);
  const baseSlice = below * baseRate;
  const overageSlice = above * 0.35;
  return { baseSlice, overageSlice, total: baseSlice + overageSlice, spend: s };
}

function runCalc() {
  const founding = document.getElementById('calc-founding')?.value === 'founding';
  const dm = __dfEconomicsDemoSuffix && !economicsDemoCleared();
  const counts = {};
  let listEntities = 0;
  ECON_TIERS.forEach((t) => {
    const n = Math.max(0, parseInt(document.getElementById('calc-count-' + t.key)?.value, 10) || 0);
    counts[t.key] = n;
    listEntities += n;
  });

  const hpRows = readHpRowsFromDom();
  const hpWithSpend = hpRows.filter((r) => {
    const sp = parseFloat(String(r.spend).replace(/,/g, ''));
    return !Number.isNaN(sp) && sp > 0;
  });
  const phaseN = Math.max(1, listEntities + hpWithSpend.length);

  const phaseName = phaseN <= 5 ? 'Provisional (1–5)' : phaseN <= 15 ? 'Franchise (6–15)' : 'Elite (16+)';
  const { setupPct } = phaseRates(phaseN);

  const tierShares = {};
  let standardNetBilled = 0;
  let standardShareTotal = 0;
  ECON_TIERS.forEach((t) => {
    const c = counts[t.key] || 0;
    if (!c) {
      tierShares[t.key] = 0;
      return;
    }
    standardNetBilled += c * t.price;
    const per = mrrSharePerClient(t.price, t.setup, phaseN, founding);
    const line = c * per.mrr;
    tierShares[t.key] = line;
    standardShareTotal += line;
  });

  const hpDetails = [];
  let hpBaseSum = 0;
  let hpOverSum = 0;
  let hpNetBilled = 0;
  hpRows.forEach((r) => {
    const sp = Math.max(0, parseFloat(String(r.spend).replace(/,/g, '')) || 0);
    const nm = (r.name || '').trim();
    if (sp <= 0 && !nm) return;
    const name = nm || 'Client';
    const splits = highProfileClientSplits(sp, phaseN, founding);
    hpNetBilled += sp;
    hpBaseSum += splits.baseSlice;
    hpOverSum += splits.overageSlice;
    hpDetails.push({ name, ...splits });
  });

  const hpShareTotal = hpBaseSum + hpOverSum;
  const esc = _escHtml;

  const resultsEl = document.getElementById('calc-results');
  if (resultsEl) {
    resultsEl.innerHTML =
      `<strong>Book phase:</strong> ${phaseName} · <strong>${phaseN}</strong> billing entities (list tiers + high-profile rows with MRR)<br>` +
      `<strong>Setup % (phase):</strong> ${(setupPct * 100).toFixed(0)}% on qualifying setup (after 31-day hold)<br><br>` +
      `<strong>Standard Total</strong> / mo: <strong>${fmtEconomicsMoney(standardShareTotal, dm)}</strong><br>` +
      `<strong>High Profile Total</strong> / mo: <strong>${fmtEconomicsMoney(hpShareTotal, dm)}</strong> ` +
      `(base slice <strong>${fmtEconomicsMoney(hpBaseSum, dm)}</strong> + 35% overage <strong>${fmtEconomicsMoney(hpOverSum, dm)}</strong>)`;
  }

  const statsEl = document.getElementById('calc-stats');
  if (statsEl) {
    statsEl.innerHTML =
      `<div class="economics-stat-group economics-stat-group--standard">` +
      `<div class="economics-stat-section economics-stat-section--std">` +
      `<div class="economics-stat-h economics-stat-h--std">Standard · tier share / mo</div>` +
      `<div class="stats-grid stats-grid--tiers">` +
      `<div class="stat-box stat-box--std"><div class="stat-val stat-val--std">${fmtEconomicsMoney(tierShares.starter, dm)}</div><div class="stat-lbl">Starter</div></div>` +
      `<div class="stat-box stat-box--std"><div class="stat-val stat-val--std">${fmtEconomicsMoney(tierShares.growth, dm)}</div><div class="stat-lbl">Growth</div></div>` +
      `<div class="stat-box stat-box--std"><div class="stat-val stat-val--std">${fmtEconomicsMoney(tierShares.scale, dm)}</div><div class="stat-lbl">Scale</div></div>` +
      `<div class="stat-box stat-box--std"><div class="stat-val stat-val--std">${fmtEconomicsMoney(tierShares.commercial, dm)}</div><div class="stat-lbl">Commercial</div></div>` +
      `</div></div>` +
      `<div class="economics-stat-section economics-stat-section--std">` +
      `<div class="economics-stat-h economics-stat-h--std">Standard · total / mo</div>` +
      `<div class="stats-grid stats-grid--std-single">` +
      `<div class="stat-box stat-box--std"><div class="stat-val stat-val--std">${fmtEconomicsMoney(standardShareTotal, dm)}</div><div class="stat-lbl">Standard Total</div></div>` +
      `</div></div></div>` +
      `<div class="economics-stat-group economics-stat-group--hp">` +
      `<div class="economics-stat-section economics-stat-section--hp">` +
      `<div class="economics-stat-h economics-stat-h--hp">High profile · totals / mo</div>` +
      `<div class="stats-grid stats-grid--hp-triple">` +
      `<div class="stat-box stat-box--hp"><div class="stat-val stat-val--hp">${fmtEconomicsMoney(hpBaseSum, dm)}</div><div class="stat-lbl stat-lbl--hp">Base slice</div></div>` +
      `<div class="stat-box stat-box--hp"><div class="stat-val stat-val--hp">${fmtEconomicsMoney(hpOverSum, dm)}</div><div class="stat-lbl stat-lbl--hp">35% overage</div></div>` +
      `<div class="stat-box stat-box--hp"><div class="stat-val stat-val--hp">${fmtEconomicsMoney(hpShareTotal, dm)}</div><div class="stat-lbl stat-lbl--hp">High Profile Total</div></div>` +
      `</div></div></div>`;
  }

  const cardsEl = document.getElementById('calc-hp-detail-cards');
  if (cardsEl) {
    if (!hpDetails.length) {
      cardsEl.innerHTML =
        '<p style="color:var(--text3);font-size:0.85rem">Add high-profile clients above with net billed MRR to see per-client base and overage.</p>';
    } else {
      cardsEl.innerHTML = hpDetails
        .map(
          (d) =>
            `<div class="calc-hp-detail-card"><h4>${esc(d.name)} · ${fmtEconomicsMoney(d.spend, dm)} billed</h4>` +
            `<div class="hp-split-row">` +
            `<div class="hp-mini-stat"><div class="hp-mini-lbl">Base slice (≤$1.5k)</div><div class="hp-mini-val">${fmtEconomicsMoney(d.baseSlice, dm)}</div></div>` +
            `<div class="hp-mini-stat hp-mini-stat--overage"><div class="hp-mini-lbl">35% overage</div><div class="hp-mini-val">${fmtEconomicsMoney(d.overageSlice, dm)}</div></div>` +
            `</div><div class="hp-line-total">Line total: <strong>${fmtEconomicsMoney(d.total, dm)}</strong> your MRR share / mo</div></div>`
        )
        .join('');
    }
  }

  const deltaEl = document.getElementById('hpc-delta-line');
  if (deltaEl) {
    const delta = hpShareTotal - standardShareTotal;
    if (delta > 0.005) {
      deltaEl.textContent = `Delta: High Profile Total is ${fmtEconomicsMoney(delta, dm)} / mo higher than Standard Total (${fmtEconomicsMoney(hpShareTotal, dm)} vs ${fmtEconomicsMoney(standardShareTotal, dm)}).`;
    } else if (delta < -0.005) {
      deltaEl.textContent = `Delta: Standard Total is ${fmtEconomicsMoney(Math.abs(delta), dm)} / mo higher than High Profile Total on these inputs.`;
    } else {
      deltaEl.textContent = 'Standard Total and High Profile Total are roughly equal on these inputs — adjust counts or MRR to see separation.';
    }
  }

  const yStdShare = standardShareTotal * 12;
  const yHpBase = hpBaseSum * 12;
  const yHpOver = hpOverSum * 12;
  const yHpShare = hpShareTotal * 12;
  const ySnap = document.getElementById('yearly-snapshot');
  if (ySnap) {
    ySnap.innerHTML =
      `<div class="yearly-snapshot-stack">` +
      `<div class="yearly-snapshot-group yearly-snapshot-group--std">` +
      `<div class="economics-stat-h economics-stat-h--std">Standard · annualized (MRR × 12)</div>` +
      `<div class="yearly-snapshot-grid yearly-snapshot-grid--single">` +
      `<div class="yearly-snapshot-item yearly-snapshot-item--std"><div class="ys-lbl">Standard Total / yr</div><div class="ys-val ys-val--std">${fmtEconomicsMoney(yStdShare, dm)}</div></div>` +
      `</div></div>` +
      `<div class="yearly-snapshot-group yearly-snapshot-group--hp">` +
      `<div class="economics-stat-h economics-stat-h--hp">High profile · annualized (MRR × 12)</div>` +
      `<div class="yearly-snapshot-grid yearly-snapshot-grid--triple">` +
      `<div class="yearly-snapshot-item yearly-snapshot-item--hp"><div class="ys-lbl ys-lbl--hp">Base slice / yr</div><div class="ys-val ys-val--hp">${fmtEconomicsMoney(yHpBase, dm)}</div></div>` +
      `<div class="yearly-snapshot-item yearly-snapshot-item--hp"><div class="ys-lbl ys-lbl--hp">35% overage / yr</div><div class="ys-val ys-val--hp">${fmtEconomicsMoney(yHpOver, dm)}</div></div>` +
      `<div class="yearly-snapshot-item yearly-snapshot-item--hp"><div class="ys-lbl ys-lbl--hp">High Profile Total / yr</div><div class="ys-val ys-val--hp">${fmtEconomicsMoney(yHpShare, dm)}</div></div>` +
      `</div></div>` +
      `</div>`;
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
  /* Tier-based calculator no longer uses #calc-tier; pricing table is static HTML. */
}

function applyEntFieldMask() {
  /* Enterprise field labels live in markup for the tier + HP client calculator. */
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
  /** Hash probe before auth listener so recovery / invite gates win before INITIAL_SESSION. */
  probePasswordRecoveryFromUrl();
  initPasswordRecoveryAuthListener();
  initCredentialHardeningSaveButton();
  await restoreSupabaseSessionUi();
  initEconomicsCalculatorUi();
  const sb0 = getSupabaseClient();
  if (sb0 && typeof sb0.auth.getSession === 'function') {
    const { data: s0 } = await sb0.auth.getSession();
    await syncPartnerEconomicsFromSession(s0.session);
  } else {
    await syncPartnerEconomicsFromSession(null);
  }
  initLoginGate();
  initPartnerForgotPassword();
  initSetPasswordGateConfirmButton();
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
