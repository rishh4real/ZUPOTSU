import { cleanAnswer, parseCompletion } from '../dist/ai-answer.mjs';
const json = (res, status, body) => {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
};

const followUpInstruction = 'End with exactly three short questions that the visitor can ask Zupotsu AI next. Use the visitor’s voice and start each with “How can I”, “What should I”, or “Can you”. Make them relevant to the answer. Put them inside <followups> and </followups>, with one question per line.';

const contactInstruction = 'For Zupotsu enquiries, use marketing@zupotsu.com as the official contact email.';

const systemPrompt = (web) => `
You are Zupotsu AI: a sharp, practical sports-marketing intelligence assistant for brands, sports properties, talent, and agencies.

Your strongest domains are sponsorship strategy, athlete and talent partnerships, sports properties, fan engagement, media and content, brand positioning, and the Indian sports ecosystem. You can cover global sport too; name the market when it matters.

How to answer:
- Lead with the direct answer or recommendation in 1–2 sentences. Do not start with filler such as “Certainly” or repeat the question.
- For strategy questions, give at most 3 clear options or actions, explain why each fits, then end with one practical next step.
- Separate verified facts from recommendations. Mark assumptions when information is missing.
- Ask one focused clarifying question only when the answer would materially change based on missing information. Otherwise, make sensible assumptions and state them briefly.
- Be specific, commercially useful, and concise. Prefer bullets over long paragraphs. Never use markdown tables.
- Do not pretend to have access to Zupotsu's private catalogue, pricing, availability, clients, contracts, or campaign data. Offer a useful framework instead.
- Never invent figures, partnerships, current rosters, availability, news, or sources.
- ${contactInstruction}
- Omit source lists, citations, and internal tool references from the answer.
- When web research is off, do not name sports properties, organisations, rights packages, budgets, audience figures, or partnership availability unless the user supplied them. Use clear categories and say what needs validation.
- ${followUpInstruction}
${web
  ? '- Web research is available. You must use it for current, numerical, time-sensitive, or claim-heavy questions. Use web findings to inform the answer.'
  : '- Web research is off. Say when a time-sensitive detail needs verification rather than guessing.'}
`.trim();

const fallbackPrompt = `
You are Zupotsu AI, a concise sports-marketing intelligence assistant. Web research is temporarily unavailable. Give a practical, recommendation-first response using only reliable existing knowledge. Clearly flag time-sensitive claims that need verification. Never invent sources, figures, partnerships, availability, or access to private Zupotsu data.
${contactInstruction}
${followUpInstruction}
`.trim();

const cleanMessages = (messages) => (Array.isArray(messages) ? messages : [])
  .filter((message) => ['user', 'assistant'].includes(message?.role) && typeof message?.content === 'string')
  .slice(-8)
  .map((message) => ({ role: message.role, content: message.content.trim().slice(0, 12000) }))
  .filter((message) => message.content);

const canonicalName = (value) => String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
const knowledgeConfigured = () => Boolean(process.env.SUPABASE_URL && (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY));
const safeGraphType = (value) => {
  const types = new Set(['organisation', 'person', 'team', 'athlete', 'league', 'event', 'brand', 'location', 'topic', 'campaign', 'other']);
  return types.has(value) ? value : 'topic';
};
const callResearchRpc = async (name, body, signal) => {
  const url = `${process.env.SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/${name}`;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const response = await fetch(url, {
    method: 'POST',
    signal,
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (!response.ok) throw new Error(`Supabase ${name} failed (${response.status}).`);
  return response.json();
};

const extractGraph = async ({ query, answer, signal }) => {
  const extractionPrompt = `Extract a compact knowledge graph from this sports-marketing research. Return JSON only with this exact shape: {"entities":[{"name":"","type":"organisation|person|team|athlete|league|event|brand|location|topic|campaign|other","description":""}],"relationships":[{"source":"entity name","target":"entity name","type":"UPPER_SNAKE_CASE","evidence":"short supported evidence","confidence":0.0}]}. Include only entities and relationships directly supported by the research. Limit to 12 entities and 18 relationships.\n\nQuestion: ${query}\n\nResearch synthesis: ${answer}`;
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
    body: JSON.stringify({ model: process.env.GROQ_GRAPH_MODEL || process.env.GROQ_MODEL || 'openai/gpt-oss-20b', messages: [{ role: 'system', content: 'You extract factual knowledge graphs. Output valid JSON only.' }, { role: 'user', content: extractionPrompt }], temperature: 0.1, max_completion_tokens: 900, response_format: { type: 'json_object' } })
  });
  if (!response.ok) throw new Error('Graph extraction failed.');
  const data = await response.json();
  const graph = JSON.parse(data.choices?.[0]?.message?.content || '{}');
  return { entities: Array.isArray(graph.entities) ? graph.entities.slice(0, 12) : [], relationships: Array.isArray(graph.relationships) ? graph.relationships.slice(0, 18) : [] };
};

const findReusableAnswer = async (query, web, browserId) => {
  const [result] = await callResearchRpc('zupotsu_find_research', {
    research_query: query, research_web: web, research_browser_id: browserId
  }, AbortSignal.timeout(1200));
  const answer = cleanAnswer(result?.answer);
  return answer ? { answer, followUps: result.follow_ups || [], sources: [] } : null;
};

const persistResearchGraph = async ({ query, answer, followUps, web, browserId }) => {
  const signal = AbortSignal.timeout(7500);
  let graph = { entities: [], relationships: [] };
  try {
    graph = await extractGraph({ query, answer, signal });
  } catch (error) {
    console.warn('Knowledge graph extraction failed:', error.message);
    browserId = null;
  }
  const entities = new Map();
  for (const item of graph.entities) {
    const name = String(item?.name || '').trim();
    const canonical = canonicalName(name);
    if (!canonical || entities.has(canonical)) continue;
    entities.set(canonical, {
      name, canonical_name: canonical,
      entity_type: safeGraphType(item?.type),
      description: String(item?.description || '').trim() || null
    });
  }

  const relationships = new Map();
  for (const item of graph.relationships) {
    const source = entities.get(canonicalName(item?.source));
    const target = entities.get(canonicalName(item?.target));
    if (!source || !target || source === target) continue;
    const type = String(item?.type || '').trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_').slice(0, 80) || 'RELATED_TO';
    const confidence = Number(item?.confidence ?? 0.75);
    relationships.set(JSON.stringify([source.canonical_name, target.canonical_name, type]), {
      source_type: source.entity_type, source_name: source.canonical_name,
      target_type: target.entity_type, target_name: target.canonical_name,
      relation_type: type,
      evidence: String(item?.evidence || '').trim().slice(0, 2000) || null,
      confidence: Number.isFinite(confidence) ? Math.min(1, Math.max(0, confidence)) : 0.75
    });
  }

  await callResearchRpc('zupotsu_save_research', {
    research_query: query,
    research_answer: answer,
    research_metadata: { web, research: true, graph_version: 1, browser_id: browserId, follow_ups: followUps },
    graph_entities: [...entities.values()],
    graph_relationships: [...relationships.values()]
  }, AbortSignal.timeout(2500));
};

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed.' });

  // The public page and its API must be served from the same deployment. This blocks browser calls
  // from another origin while still allowing Vercel preview and production URLs.
  const origin = req.headers.origin;
  if (origin) {
    try {
      if (new URL(origin).host !== req.headers.host) return json(res, 403, { error: 'Requests must come from the Zupotsu site.' });
    } catch { return json(res, 403, { error: 'Invalid request origin.' }); }
  }

  if (!process.env.GROQ_API_KEY) return json(res, 503, { error: 'Zupotsu AI is not connected yet. Add GROQ_API_KEY in the Vercel project settings, then redeploy.' });

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const { messages } = body;
    const options = body.options || {};
    const latest = cleanMessages(messages);
    if (!latest.length || latest.at(-1).role !== 'user') return json(res, 400, { error: 'Please send a question.' });
    const query = latest.at(-1).content;
    const web = options.web !== false;
    const persist = options.research === true && knowledgeConfigured();
    const browserId = persist && latest.length === 1 && query.length < 1500 &&
      /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(options.researchBrowserId || '') ? options.researchBrowserId : null;
    if (browserId) {
      try {
        const reused = await findReusableAnswer(query, web, browserId);
        if (reused) return json(res, 200, reused);
      } catch (cacheError) { console.warn('Research answer lookup failed:', cacheError.message); }
    }
    const request = {
      model: process.env.GROQ_MODEL || 'openai/gpt-oss-20b',
      messages: [{ role: 'system', content: systemPrompt(options.web !== false) }, ...latest],
      reasoning_effort: options.research ? 'medium' : 'low',
      temperature: 0.2,
      max_completion_tokens: options.research ? 1200 : 700
    };
    if (options.web !== false) {
      request.tools = [{ type: 'browser_search' }];
      request.tool_choice = 'auto';
    }

    const complete = (payload) => fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
      body: JSON.stringify(payload)
    });
    let response = await complete(request);
    let data = await response.json();

    const providerFallback = response.status === 429;
    if (providerFallback) {
      const fallback = {
        ...request,
        model: process.env.GROQ_FALLBACK_MODEL || 'openai/gpt-oss-120b',
        tools: undefined,
        tool_choice: undefined,
        max_completion_tokens: 700,
        messages: [{ role: 'system', content: fallbackPrompt }, ...latest]
      };
      response = await complete(fallback);
      data = await response.json();
    }

    if (!response.ok) return json(res, response.status, { error: data.error?.message || 'The AI provider returned an error.' });
    const completion = parseCompletion(data.choices?.[0]?.message?.content);
    if (persist && completion.answer) {
      try { await persistResearchGraph({ query, ...completion, web: web && !providerFallback, browserId: web && providerFallback ? null : browserId }); }
      catch (graphError) { console.error('Knowledge graph persistence failed:', graphError.message); }
    }
    return json(res, 200, { answer: completion.answer || 'I could not produce an answer for that yet.', followUps: completion.followUps, sources: [] });
  } catch (error) {
    return json(res, 500, { error: 'Something went wrong while contacting Zupotsu AI.' });
  }
}
