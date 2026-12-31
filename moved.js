/*
 * Carries saved data over from the site's first address. Browsers keep storage
 * per address, so the old one forwards here with its data in #moved=<base64url
 * of {"v":1,"data":{key: raw string}}>. Runs first in <head>, before anything
 * reads storage. Safe to receive again: what was carried once is remembered.
 */
(() => {
  'use strict';
  const FROM = 'https://iron-dominion.netlify.app', TAG = '#moved=';
  const TRAINING = 'iron_dominion_training_v1', BACKUP = `${TRAINING}_backup`, OWNER = 'iron_dominion_history_owner_v1', SEEN = 'iron_dominion_moved_v1';
  // Any other hash, such as a sign-in confirmation, is left alone.
  if (!location.hash.startsWith(TAG)) return;
  const payload = location.hash.slice(TAG.length);
  history.replaceState(history.state, '', location.pathname + location.search);
  try {
    // Only the old address may send data, so a crafted link cannot add any.
    if (!document.referrer || new URL(document.referrer).origin !== FROM) return;
    const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
    const parse = (text) => { try { return JSON.parse(text); } catch { return undefined; } };
    const get = (key) => localStorage.getItem(key);
    const bytes = Uint8Array.from(atob(payload.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const message = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (message?.v !== 1 || !isObject(message.data)) return;
    const data = new Map(Object.entries(message.data).filter(([, v]) => typeof v === 'string'));

    for (const [key, value] of data) {
      const ok = key === 'dominion_theme' ? value === 'light' || value === 'dark' : /^dominion_[a-z0-9_]{1,60}$/.test(key) && parse(value) !== undefined;
      if (ok && get(key) === null) localStorage.setItem(key, value);
    }

    const theirs = parse(data.get(TRAINING)), stored = parse(get(TRAINING)), here = isObject(stored) ? stored : {};
    const from = /^[\w-]{1,80}$/.test(data.get(OWNER) || '') ? data.get(OWNER) : '', owner = get(OWNER) || '';
    // Two different accounts: leave this one's history alone. The other account has its own copy online.
    if (!isObject(theirs) || (owner && from && owner !== from)) return;

    const before = parse(get(SEEN)), seen = new Set(Array.isArray(before) ? before : []), first = !seen.size;
    const id = (h) => `${h.date || ''}|${h.day || ''}|${h.ms || ''}|${h.completed || ''}|${h.total || ''}`; // same rule as uniqueHistory in account-client.mjs
    const list = (s) => (Array.isArray(s.history) ? s.history.filter(isObject) : []);
    const isOpen = (s) => !!s.startedAt && !s.finished, session = `open|${theirs.startedAt}`;
    const mine = list(here), known = new Set(mine.map(id)), cloud = new Set(mine.map((h) => h.cloudId).filter(Boolean));
    const added = list(theirs).filter((h) => { const k = id(h); if (seen.has(k) || known.has(k) || cloud.has(h.cloudId)) return false; known.add(k); return true; });

    let next = { ...here };
    if (first && !mine.length && !isOpen(here)) next = { ...theirs }; // nothing done here yet, so take the old state whole
    else if (isOpen(theirs) && !isOpen(here) && !seen.has(session) && theirs.v >= 2) {
      for (const k of ['v', 'program', 'day', 'selected', 'startedAt', 'runSince', 'elapsedBefore', 'finished', 'checked', 'results']) next[k] = theirs[k];
    } else if (first && !isOpen(here) && theirs.program && !mine.some((h) => h.program >= 2)) next.program = theirs.program;
    const when = (h) => String(h.createdAt || h.date || '');
    next.history = [...mine, ...added].sort((a, b) => when(b).localeCompare(when(a)));

    // The owner goes first, so an account's workouts are never here without it.
    if (added.length && from && !owner) localStorage.setItem(OWNER, from);
    localStorage.setItem(TRAINING, JSON.stringify(next));
    if (isObject(parse(data.get(BACKUP))) && get(BACKUP) === null && first) localStorage.setItem(BACKUP, data.get(BACKUP));
    list(theirs).forEach((h) => seen.add(id(h))); if (isOpen(theirs)) seen.add(session); seen.add('moved');
    localStorage.setItem(SEEN, JSON.stringify([...seen]));
  } catch (error) { console.warn('Saved data could not be carried over from the old address.', error); }
})();
