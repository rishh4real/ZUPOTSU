-- Keep the graph in its private schema and expose only server-role entry points.
create or replace function public.zupotsu_save_research(
  research_query text, research_answer text, research_metadata jsonb,
  graph_entities jsonb, graph_relationships jsonb
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  run_id uuid;
  source_id uuid;
  entity_count integer;
  relationship_count integer;
begin
  insert into knowledge.research_runs (query, answer, status, metadata)
  values (research_query, research_answer, 'processing', research_metadata)
  returning id into run_id;

  insert into knowledge.sources (canonical_url, title, publisher, content, metadata)
  values ('zupotsu://research/' || run_id, 'Zupotsu AI research synthesis', 'Zupotsu AI',
          research_answer, jsonb_build_object('research_run_id', run_id))
  returning id into source_id;

  with saved_entities as (
    insert into knowledge.entities (entity_type, canonical_name, name, description)
    select entity_type, canonical_name, name, description
    from jsonb_to_recordset(graph_entities)
      as e(entity_type text, canonical_name text, name text, description text)
    order by entity_type, canonical_name
    on conflict (entity_type, canonical_name) do update
      set name = excluded.name, description = coalesce(excluded.description, entities.description),
          updated_at = now()
    returning id, name
  )
  insert into knowledge.entity_mentions (run_id, source_id, entity_id, mention_text, confidence)
  select run_id, source_id, id, name, .85 from saved_entities;
  get diagnostics entity_count = row_count;

  insert into knowledge.relationships
    (run_id, source_id, source_entity_id, target_entity_id, relation_type, evidence, confidence)
  select run_id, source_id, origin.id, target.id, edge.relation_type, edge.evidence, edge.confidence
  from jsonb_to_recordset(graph_relationships) as edge(
    source_type text, source_name text, target_type text, target_name text,
    relation_type text, evidence text, confidence numeric
  )
  join knowledge.entities origin
    on origin.entity_type = edge.source_type and origin.canonical_name = edge.source_name
  join knowledge.entities target
    on target.entity_type = edge.target_type and target.canonical_name = edge.target_name
  where origin.id <> target.id;
  get diagnostics relationship_count = row_count;

  update knowledge.research_runs
  set status = 'complete', completed_at = now(),
      metadata = research_metadata || jsonb_build_object(
        'entity_count', entity_count, 'relationship_count', relationship_count
      )
  where id = run_id;

  return run_id;
end;
$$;

create index if not exists research_runs_browser_recent_idx
on knowledge.research_runs ((metadata->>'browser_id'), completed_at desc)
where status = 'complete' and metadata->>'browser_id' is not null;

create or replace function public.zupotsu_find_research(
  research_query text, research_web boolean, research_browser_id uuid
)
returns table(answer text, follow_ups jsonb)
language sql stable
set search_path = ''
as $$
  select r.answer, coalesce(r.metadata->'follow_ups', '[]'::jsonb)
  from knowledge.research_runs r
  where r.query = research_query and r.status = 'complete'
    and r.metadata->>'web' = research_web::text
    and r.metadata->>'browser_id' = research_browser_id::text
    and r.completed_at > now() - interval '30 minutes'
  order by r.completed_at desc
  limit 1;
$$;

revoke all on function public.zupotsu_save_research(text, text, jsonb, jsonb, jsonb)
  from public, anon, authenticated;
revoke all on function public.zupotsu_find_research(text, boolean, uuid)
  from public, anon, authenticated;
grant execute on function public.zupotsu_save_research(text, text, jsonb, jsonb, jsonb)
  to service_role;
grant execute on function public.zupotsu_find_research(text, boolean, uuid)
  to service_role;
