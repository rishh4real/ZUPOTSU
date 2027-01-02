const articles = [
  'the-match-ends-the-opportunity-doesnt',
  'beyond-cricket-indias-pickleball-moment',
  'ipl-60-days-of-cricket-365-days-of-business'
];
const bucket = 'zupotsu-insight-views';
const pageSize = 1000;
const validSession = /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', status === 200
    ? 'public, max-age=0, s-maxage=60'
    : 'no-store');
  res.end(body === undefined ? undefined : JSON.stringify(body));
}

function storage(path, body, upsert) {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, '');
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Supabase credentials are missing.');

  return fetch(url + '/storage/v1/' + path, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json',
      ...(upsert === false ? { 'x-upsert': 'false' } : {})
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(4500)
  });
}

async function countViews(slug) {
  const ids = new Set();
  for (let offset = 0;; offset += pageSize) {
    const result = await storage('object/list/' + bucket, {
      prefix: slug,
      limit: pageSize,
      offset,
      sortBy: { column: 'name', order: 'asc' }
    });
    if (!result.ok) throw new Error('Could not read view events.');
    const entries = await result.json();
    for (const entry of entries) {
      if (entry.id && entry.name.endsWith('.json')) ids.add(entry.id);
    }
    if (entries.length < pageSize) return ids.size;
  }
}

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const totals = await Promise.all(articles.map(async slug => [slug, await countViews(slug)]));
      return send(res, 200, Object.fromEntries(totals));
    }
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST');
      return send(res, 405, { error: 'Method not allowed.' });
    }
    const { origin, host } = req.headers;
    if (!origin || URL.parse(origin)?.host !== host) {
      return send(res, 403, { error: 'Requests must come from this site.' });
    }
    const { article, session } = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    if (!articles.includes(article) || typeof session !== 'string' || !validSession.test(session)) {
      return send(res, 400, { error: 'Invalid view event.' });
    }
    const result = await storage(`object/${bucket}/${article}/${session.toLowerCase()}.json`, {}, false);
    if (!result.ok) {
      const error = await result.json().catch(() => ({}));
      if (result.status !== 409 && error.error !== 'Duplicate' && error.statusCode !== '409') {
        throw new Error('Could not save view event.');
      }
    }
    return send(res, 204);
  } catch {
    return send(res, 503, { error: 'View counts are temporarily unavailable.' });
  }
}
