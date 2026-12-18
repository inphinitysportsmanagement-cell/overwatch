// JNMC accounts: sign up / sign in with Supabase, and log which stories signed-in readers open.
// Fill in the two values below from Supabase → Project Settings → API.
// (The "anon public" key is meant to be public. NEVER put the "service_role" key here.)
const SUPABASE_URL = '';
const SUPABASE_ANON_KEY = '';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let sb = null, user = null, mode = 'signin';

const css = `
  .acct-btn { flex: none; height: 28px; padding: 0 12px; border: 1px solid var(--text); font-size: 12px; font-weight: 700; letter-spacing: .02em; }
  .acct-btn:hover { background: var(--text); color: var(--bg); }
  .acct-btn.in { border-color: var(--line); font-weight: 600; max-width: 180px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .acct-menu { position: absolute; right: 0; top: calc(100% + 6px); background: var(--panel); border: 1px solid var(--line); box-shadow: 0 8px 24px rgba(0,0,0,.12); min-width: 220px; z-index: 35; padding: 12px; font-size: 13px; }
  .acct-menu small { display: block; color: var(--dim); margin-bottom: 4px; }
  .acct-menu b { display: block; word-break: break-all; margin-bottom: 12px; }
  .acct-menu button { width: 100%; padding: 8px; border: 1px solid var(--line); font-weight: 700; }
  .acct-menu button:hover { border-color: var(--text); }
  .acct-wrap { position: relative; flex: none; }
  .acct-bg { position: fixed; inset: 0; background: rgba(0,0,0,.45); z-index: 60; display: grid; place-items: center; padding: 16px; }
  .acct-card { background: var(--panel); color: var(--text); width: min(400px, 100%); padding: 28px 26px 22px; position: relative; box-shadow: 0 20px 60px rgba(0,0,0,.3); }
  .acct-card h2 { font-family: 'Playfair Display', Georgia, serif; font-weight: 900; font-size: 28px; margin: 0 0 4px; }
  .acct-card p.sub { margin: 0 0 18px; color: var(--muted); font-size: 14px; line-height: 1.45; }
  .acct-card label { display: block; font-size: 12px; font-weight: 700; margin: 12px 0 5px; }
  .acct-card input { width: 100%; padding: 11px 12px; font: inherit; font-size: 15px; border: 1px solid var(--line); background: var(--bg); color: var(--text); }
  .acct-card input:focus { outline: 2px solid var(--text); outline-offset: -1px; }
  .acct-card .go { width: 100%; margin-top: 18px; padding: 12px; background: var(--brand); color: #fff; font-weight: 800; font-size: 15px; }
  .acct-card .go:disabled { opacity: .6; cursor: wait; }
  .acct-card .links { display: flex; justify-content: space-between; gap: 10px; margin-top: 14px; font-size: 13px; }
  .acct-card .links button { color: var(--muted); text-decoration: underline; padding: 0; }
  .acct-card .links button:hover { color: var(--text); }
  .acct-card .x { position: absolute; top: 10px; right: 12px; font-size: 20px; color: var(--dim); padding: 4px 8px; }
  .acct-card .msg { margin-top: 14px; font-size: 13px; line-height: 1.45; padding: 10px 12px; background: var(--panel-2); }
  .acct-card .msg.err { background: #fdecec; color: #8c1d1d; }
  .acct-card .fine { margin-top: 14px; font-size: 11px; color: var(--dim); line-height: 1.5; }
  .acct-card .fine a { text-decoration: underline; }
`;

const COPY = {
  signin: { h: 'Sign in', sub: 'Welcome back to JNMC, the Joint Network for Media Correctness.', btn: 'Sign in', pass: true },
  signup: { h: 'Create your account', sub: 'Free. Takes ten seconds.', btn: 'Create account', pass: true },
  reset:  { h: 'Reset password', sub: "Enter your email and we'll send you a link to choose a new password.", btn: 'Send reset link', pass: false },
  newpass:{ h: 'Choose a new password', sub: 'Pick a new password for your account.', btn: 'Save password', pass: true, noEmail: true },
};

function openModal(m = 'signin', note = '') {
  mode = m;
  closeModal();
  const c = COPY[m];
  const bg = document.createElement('div');
  bg.className = 'acct-bg'; bg.id = 'acctModal';
  bg.innerHTML = `<form class="acct-card" id="acctForm" role="dialog" aria-modal="true" aria-label="${c.h}">
      <button type="button" class="x" data-acct-close aria-label="Close">×</button>
      <h2>${c.h}</h2><p class="sub">${c.sub}</p>
      ${c.noEmail ? '' : `<label for="acctEmail">Email</label><input id="acctEmail" name="email" type="email" autocomplete="email" required>`}
      ${c.pass ? `<label for="acctPass">Password</label><input id="acctPass" name="password" type="password" minlength="8" autocomplete="${m === 'signin' ? 'current-password' : 'new-password'}" required placeholder="${m === 'signin' ? '' : 'At least 8 characters'}">` : ''}
      <button class="go" type="submit">${c.btn}</button>
      <div class="links">
        ${m === 'signin' ? `<button type="button" data-acct-mode="signup">New here? Create an account</button><button type="button" data-acct-mode="reset">Forgot password?</button>` : ''}
        ${m === 'signup' ? `<button type="button" data-acct-mode="signin">Already have an account? Sign in</button>` : ''}
        ${m === 'reset' ? `<button type="button" data-acct-mode="signin">Back to sign in</button>` : ''}
      </div>
      <div class="msg${note.startsWith('!') ? ' err' : ''}" id="acctMsg" ${note ? '' : 'hidden'}>${esc(note.replace(/^!/, ''))}</div>
      ${m === 'signup' ? `<div class="fine">By creating an account you agree that JNMC saves your email and the stories you open while signed in. <a href="privacy.html" target="_blank">Privacy policy</a></div>` : ''}
    </form>`;
  document.body.appendChild(bg);
  bg.querySelector('input')?.focus();
}
function closeModal() { $('acctModal')?.remove(); }
function say(text, err = false) { const m = $('acctMsg'); if (!m) return; m.hidden = false; m.className = 'msg' + (err ? ' err' : ''); m.textContent = text; }

const friendly = e => {
  const t = e?.message || String(e);
  if (/invalid login/i.test(t)) return 'Wrong email or password.';
  if (/email not confirmed/i.test(t)) return 'Check your inbox and click the confirmation link first.';
  if (/already registered/i.test(t)) return 'That email already has an account. Try signing in.';
  if (/failed to fetch|network/i.test(t)) return "Couldn't reach the login server. Check your connection and try again.";
  if (/rate limit|too many/i.test(t)) return 'Too many tries. Wait a few minutes and try again.';
  return t;
};

async function submit(e) {
  e.preventDefault();
  const f = e.target, btn = f.querySelector('.go');
  const email = f.email?.value.trim(), password = f.password?.value;
  btn.disabled = true;
  try {
    if (mode === 'signin') {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
      closeModal(); toast('Signed in');
    } else if (mode === 'signup') {
      const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin } });
      if (error) throw error;
      if (data.session) { closeModal(); toast('Welcome to JNMC, the Joint Network for Media Correctness'); }
      else if (data.user && !data.user.identities?.length) say('That email already has an account. Try signing in.', true);
      else say(`Almost done: we sent a confirmation link to ${email}. Click it to finish signing up.`);
    } else if (mode === 'reset') {
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin });
      if (error) throw error;
      say(`If ${email} has an account, a reset link is on its way.`);
    } else if (mode === 'newpass') {
      const { error } = await sb.auth.updateUser({ password });
      if (error) throw error;
      closeModal(); toast('Password updated');
    }
  } catch (err) { say(friendly(err), true); }
  btn.disabled = false;
}

function toast(text) {
  const t = $('toast'); if (!t) return;
  t.textContent = text; t.classList.add('on');
  setTimeout(() => t.classList.remove('on'), 2200);
}

function renderButton() {
  const slot = $('acctSlot'); if (!slot) return;
  slot.innerHTML = user
    ? `<button class="acct-btn in" data-acct-menu title="${esc(user.email)}">${esc(user.email.split('@')[0])} ▾</button>`
    : `<button class="acct-btn" data-acct-open>Sign in</button>`;
}

let seenOnce = false;
async function setUser(u) {
  user = u; renderButton();
  if (u && !seenOnce) {
    seenOnce = true;
    sb.from('profiles').update({ last_seen: new Date().toISOString() }).eq('id', u.id).then(() => {}, () => {});
  }
}

// Called by the page when a story is opened. Only logs for signed-in readers.
const recent = new Map();
window.jnmcLogRead = a => {
  if (!sb || !user || !a?.link) return;
  if (Date.now() - (recent.get(a.link) || 0) < 10 * 60000) return; // count a re-open within 10 min once
  recent.set(a.link, Date.now());
  sb.from('reads').insert({ link: a.link, title: (a.title || '').slice(0, 300), source: a.source || null, lean: a.lean || null })
    .then(({ error }) => { if (error) console.warn('JNMC read log:', error.message); });
};

document.addEventListener('click', async e => {
  if (e.target.closest('[data-acct-open]')) return openModal('signin');
  if (e.target.closest('[data-acct-close]') || e.target.id === 'acctModal') return closeModal();
  const m = e.target.closest('[data-acct-mode]');
  if (m) return openModal(m.dataset.acctMode);
  if (e.target.closest('[data-acct-out]')) { await sb.auth.signOut(); $('acctMenu')?.remove(); return toast('Signed out'); }
  if (e.target.closest('[data-acct-menu]')) {
    if ($('acctMenu')) return $('acctMenu').remove();
    const menu = document.createElement('div');
    menu.className = 'acct-menu'; menu.id = 'acctMenu';
    menu.innerHTML = `<small>Signed in as</small><b>${esc(user?.email)}</b><button data-acct-out>Sign out</button>`;
    $('acctSlot').appendChild(menu);
    return;
  }
  if (!e.target.closest('#acctMenu')) $('acctMenu')?.remove();
});
document.addEventListener('submit', e => { if (e.target.id === 'acctForm') submit(e); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeModal(); $('acctMenu')?.remove(); } });

async function start() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return; // accounts not set up yet: show nothing
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));
  renderButton();
  try {
    const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2.49.4');
    sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  } catch (err) { console.warn('JNMC accounts failed to load:', err); $('acctSlot').innerHTML = ''; return; }
  sb.auth.onAuthStateChange((event, session) => {
    setUser(session?.user || null);
    if (event === 'PASSWORD_RECOVERY') openModal('newpass');
    if (event === 'SIGNED_IN' && location.hash.includes('type=signup')) toast('Email confirmed. Welcome to JNMC');
  });
  const { data } = await sb.auth.getSession();
  setUser(data.session?.user || null);
}
start();
