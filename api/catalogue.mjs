const send = (res, status, body) => {
  res.status(status)
    .setHeader('Content-Type', 'application/json; charset=utf-8')
    .setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600')
    .send(JSON.stringify(body));
};

const supabaseRead = async (table, select) => {
  const baseUrl = process.env.SUPABASE_URL?.replace(/\/$/, '');
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!baseUrl || !key) throw new Error('Supabase catalogue credentials are not configured.');

  const response = await fetch(`${baseUrl}/rest/v1/${table}?select=${encodeURIComponent(select)}&limit=1000`, {
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      Accept: 'application/json',
      'Accept-Profile': 'public'
    }
  });
  if (!response.ok) throw new Error(`Could not read ${table} (${response.status}).`);
  return response.json();
};

const normaliseSport = (value) => {
  if (Array.isArray(value)) return value.filter(Boolean).join(', ');
  if (typeof value === 'string') return value.replace(/[\[\]"]/g, '').trim();
  return '';
};

const initials = (name) => String(name || 'ZU')
  .split(/\s+/)
  .filter(Boolean)
  .slice(0, 2)
  .map((part) => part[0])
  .join('')
  .toUpperCase();

const usableImageUrl = (record) => {
  if (!record || typeof record !== 'object') return null;
  const preferredFields = ['url', 'media_url', 'image_url', 'file_url', 'public_url', 'path'];
  const candidate = preferredFields.map((field) => record[field]).find((value) => typeof value === 'string' && /^(https?:\/\/|\/)/i.test(value));
  return candidate || null;
};

export default async function handler(req, res) {
  if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed.' });

  const origin = req.headers.origin;
  if (origin) {
    try {
      if (new URL(origin).host !== req.headers.host) return send(res, 403, { error: 'Requests must come from the Zupotsu site.' });
    } catch {
      return send(res, 403, { error: 'Invalid request origin.' });
    }
  }

  try {
    const [details, assets, opportunities, organisations, media] = await Promise.all([
      supabaseRead('AssetDetails', 'id,asset_id,name,headline,about'),
      supabaseRead('Asset', 'id,sport_type,sport,asset_type_id,organization_id'),
      supabaseRead('Opportunities', 'id,asset_id,opportunity_type,opportunities,custom_pricing'),
      supabaseRead('Organization', 'id,name,type'),
      supabaseRead('AssetMedia', '*')
    ]);

    const assetsById = new Map(assets.map((asset) => [String(asset.id), asset]));
    const organisationById = new Map(organisations.map((organisation) => [String(organisation.id), organisation]));
    const opportunitiesByAsset = new Map();
    opportunities.forEach((opportunity) => {
      const key = String(opportunity.asset_id);
      const list = opportunitiesByAsset.get(key) || [];
      list.push(opportunity);
      opportunitiesByAsset.set(key, list);
    });
    const mediaByAsset = new Map();
    media.forEach((item) => {
      const key = String(item.asset_id || '');
      if (!key || mediaByAsset.has(key)) return;
      const url = usableImageUrl(item);
      if (url) mediaByAsset.set(key, url);
    });

    const catalogue = details
      .filter((detail) => detail?.asset_id && detail?.name)
      .map((detail) => {
        const asset = assetsById.get(String(detail.asset_id)) || {};
        const organisation = organisationById.get(String(asset.organization_id)) || {};
        const linkedOpportunities = opportunitiesByAsset.get(String(detail.asset_id)) || [];
        const sport = normaliseSport(asset.sport) || 'Sports';
        return {
          id: String(detail.asset_id),
          name: String(detail.name).trim(),
          headline: String(detail.headline || '').trim(),
          about: String(detail.about || '').trim(),
          sport,
          sportType: asset.sport_type || null,
          organisation: organisation.name || null,
          photo: mediaByAsset.get(String(detail.asset_id)) || null,
          opportunities: linkedOpportunities.map((opportunity) => ({
            type: opportunity.opportunity_type || 'Opportunity',
            name: opportunity.opportunities || 'Partnership opportunity',
            customPricing: Boolean(opportunity.custom_pricing)
          })),
          mark: initials(detail.name)
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    return send(res, 200, {
      updatedAt: new Date().toISOString(),
      total: catalogue.length,
      assets: catalogue
    });
  } catch (error) {
    console.error('Catalogue read failed:', error.message);
    return send(res, 503, { error: 'The live catalogue is temporarily unavailable.' });
  }
}
