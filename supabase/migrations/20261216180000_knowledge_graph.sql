create extension if not exists pgcrypto;
create extension if not exists vector;
create schema if not exists knowledge;

create table if not exists knowledge.research_runs (
  id uuid primary key default gen_random_uuid(), query text not null,
  status text not null default 'queued' check (status in ('queued','processing','complete','failed')),
  answer text, metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(), completed_at timestamptz
);
create table if not exists knowledge.sources (
  id uuid primary key default gen_random_uuid(), canonical_url text unique, title text, publisher text,
  published_at timestamptz, content text, content_hash text, metadata jsonb not null default '{}'::jsonb,
  embedding vector(1536), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists knowledge.entities (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('organisation','person','team','athlete','league','event','brand','location','topic','campaign','other')),
  name text not null, canonical_name text not null, description text, metadata jsonb not null default '{}'::jsonb,
  embedding vector(1536), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(entity_type, canonical_name)
);
create table if not exists knowledge.entity_mentions (
  id uuid primary key default gen_random_uuid(), run_id uuid not null references knowledge.research_runs(id) on delete cascade,
  source_id uuid references knowledge.sources(id) on delete cascade, entity_id uuid not null references knowledge.entities(id) on delete cascade,
  mention_text text, confidence numeric(4,3) not null default .8 check (confidence between 0 and 1), created_at timestamptz not null default now()
);
create table if not exists knowledge.relationships (
  id uuid primary key default gen_random_uuid(), run_id uuid references knowledge.research_runs(id) on delete set null,
  source_entity_id uuid not null references knowledge.entities(id) on delete cascade,
  target_entity_id uuid not null references knowledge.entities(id) on delete cascade,
  relation_type text not null, evidence text, source_id uuid references knowledge.sources(id) on delete set null,
  confidence numeric(4,3) not null default .8 check (confidence between 0 and 1), valid_from timestamptz, valid_to timestamptz,
  metadata jsonb not null default '{}'::jsonb, created_at timestamptz not null default now(),
  check (source_entity_id <> target_entity_id), unique(source_entity_id,target_entity_id,relation_type,source_id)
);
create index if not exists research_runs_created_at_idx on knowledge.research_runs(created_at desc);
create index if not exists sources_url_idx on knowledge.sources(canonical_url);
create index if not exists entities_name_idx on knowledge.entities(canonical_name);
create index if not exists mentions_run_idx on knowledge.entity_mentions(run_id);
create index if not exists mentions_entity_idx on knowledge.entity_mentions(entity_id);
create index if not exists relationships_source_idx on knowledge.relationships(source_entity_id);
create index if not exists relationships_target_idx on knowledge.relationships(target_entity_id);
create index if not exists relationships_type_idx on knowledge.relationships(relation_type);
alter table knowledge.research_runs enable row level security;
alter table knowledge.sources enable row level security;
alter table knowledge.entities enable row level security;
alter table knowledge.entity_mentions enable row level security;
alter table knowledge.relationships enable row level security;
create or replace function knowledge.search_entities(search_term text, result_limit int default 12)
returns table(id uuid, entity_type text, name text, description text, degree bigint)
language sql stable security definer set search_path = knowledge, public as $$
  select e.id,e.entity_type,e.name,e.description,count(r.id) filter(where r.id is not null) as degree
  from knowledge.entities e left join knowledge.relationships r on r.source_entity_id=e.id or r.target_entity_id=e.id
  where e.name ilike '%'||search_term||'%' group by e.id order by degree desc,e.name limit greatest(1,least(result_limit,50));
$$;
grant usage on schema knowledge to service_role;
grant all on all tables in schema knowledge to service_role;
grant execute on function knowledge.search_entities(text,int) to service_role;
