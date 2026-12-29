-- MAX AI generic record store, restricted to backend service-role access.
alter table public.max_ai_records drop constraint if exists max_ai_records_collection_check;
alter table public.max_ai_records add constraint max_ai_records_collection_check check (collection in (
  'users','subscriptions','chatSessions','memories','videoProjects',
  'softwareProjects','payments','settings','integrations','appConfig'
));

create or replace function public.max_ai_upsert_record(
  p_collection text, p_record_id text, p_data jsonb, p_merge boolean default true
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.max_ai_records(collection, record_id, data)
  values (p_collection, p_record_id, coalesce(p_data, '{}'::jsonb))
  on conflict (collection, record_id) do update
  set data = case when p_merge then public.max_ai_records.data || excluded.data else excluded.data end,
      updated_at = now();
end;
$$;

create or replace function public.max_ai_claim_video_project()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare claimed record;
declare now_ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  with candidate as (
    select collection, record_id
    from public.max_ai_records
    where collection = 'videoProjects' and data->>'status' = 'queued'
    order by coalesce(nullif(data->>'createdAt','')::bigint, 0) asc
    for update skip locked
    limit 1
  )
  update public.max_ai_records r
  set data = r.data || jsonb_build_object('status','processing','startedAt',now_ms,'updatedAt',now_ms),
      updated_at = now()
  from candidate c
  where r.collection = c.collection and r.record_id = c.record_id
  returning r.record_id, r.data into claimed;
  if not found then return null; end if;
  return jsonb_build_object('id', claimed.record_id) || claimed.data;
end;
$$;

revoke all on function public.max_ai_upsert_record(text,text,jsonb,boolean) from public, anon, authenticated;
revoke all on function public.max_ai_claim_video_project() from public, anon, authenticated;
grant execute on function public.max_ai_upsert_record(text,text,jsonb,boolean) to service_role;
grant execute on function public.max_ai_claim_video_project() to service_role;
