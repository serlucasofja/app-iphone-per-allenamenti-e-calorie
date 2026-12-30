// Spazio online per il widget di Ghisa: conserva un solo riepilogo, quello dell'app che si collega per prima.
// PUT/DELETE /w  con la chiave segreta (resta nell'app) · GET /r/<sha-256 della chiave> (l'indirizzo del widget, sola lettura)
const MAX = 6000;
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const reply = (status, body, h = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', ...h } });

export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url), cors = { 'access-control-allow-origin': env.ORIGIN, 'access-control-allow-methods': 'PUT, DELETE', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '86400', vary: 'origin' };
    if (pathname === '/w') {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
      if (req.method !== 'PUT' && req.method !== 'DELETE') return reply(405, { errore: 'metodo' }, cors);
      const key = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.get('authorization') || '')?.[1];
      if (!key) return reply(401, { errore: 'chiave' }, cors);
      const id = await sha(key), owner = await env.DATI.get('owner');
      if (owner && owner !== id) return reply(403, { errore: 'occupato' }, cors);
      if (req.method === 'DELETE') { await env.DATI.delete('riepilogo'); await env.DATI.delete('owner'); return reply(200, { ok: true }, cors); }
      const text = await req.text(); if (text.length > MAX) return reply(413, { errore: 'troppo grande' }, cors);
      let d; try { d = JSON.parse(text); } catch { d = null; }
      if (d?.v !== 1 || !/^\d{4}-\d\d-\d\d$/.test(d.day)) return reply(400, { errore: 'formato' }, cors);
      if (!owner) await env.DATI.put('owner', id);
      await env.DATI.put('riepilogo', text);
      return reply(200, { ok: true }, cors);
    }
    const id = /^\/r\/([0-9a-f]{64})$/.exec(pathname)?.[1];
    if (!id || req.method !== 'GET' || await env.DATI.get('owner') !== id) return reply(404, { errore: 'non trovato' });
    const text = await env.DATI.get('riepilogo');
    return text ? new Response(text, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } }) : reply(404, { errore: 'non trovato' });
  },
};
