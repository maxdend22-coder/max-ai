-- MAX AI production storage and subscription usage primitives.
-- All runtime reads/writes are performed by the backend with a server-side secret key.
create table if not exists public.max_ai_records (
  collection text not null check (collection ~ '^[A-Za-z][A-Za-z0-9_-]{0,63}$'),
  record_id text not null check (length(record_id) between 1 and 512),
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (collection, record_id)
);

alter table public.max_ai_records enable row level security;
revoke all on table public.max_ai_records from public, anon, authenticated;
grant select, insert, update, delete on table public.max_ai_records to service_role;

create or replace function public.max_ai_upsert_record(
  p_collection text,
  p_record_id text,
  p_data jsonb,
  p_merge boolean default true
) returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_collection is null or p_collection !~ '^[A-Za-z][A-Za-z0-9_-]{0,63}$'
     or p_record_id is null or length(p_record_id) < 1 or length(p_record_id) > 512 then
    raise exception 'invalid record key';
  end if;

  insert into public.max_ai_records(collection, record_id, data)
  values (p_collection, p_record_id, coalesce(p_data, '{}'::jsonb))
  on conflict (collection, record_id) do update
  set data = case
        when p_merge then public.max_ai_records.data || excluded.data
        else excluded.data
      end,
      updated_at = now();
end;
$$;

create or replace function public.max_ai_claim_video_project()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  claimed record;
  now_ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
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

create or replace function public.max_ai_activate_plan(
  p_uid text,
  p_payment_id text,
  p_plan_id text,
  p_duration_hours integer
) returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  user_data jsonb;
  current_subscription jsonb;
  processed_ids jsonb;
  next_subscription jsonb;
  now_ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  prior_expiry bigint := 0;
  started_at_ms bigint;
  activation_record_id text;
  normalized_plan_id text;
begin
  normalized_plan_id := case when p_plan_id = 'VIDEO_PRO' then 'DIAMOND' else p_plan_id end;

  if p_uid is null or length(trim(p_uid)) = 0
     or p_payment_id is null or length(trim(p_payment_id)) = 0
     or length(p_payment_id) > 128
     or normalized_plan_id not in ('BRONZE','SILVER','GOLD','DIAMOND')
     or p_duration_hours is null or p_duration_hours < 1 or p_duration_hours > 8760 then
    raise exception 'invalid paid plan activation arguments';
  end if;

  activation_record_id := 'payment_activation_' || p_payment_id;

  select data into user_data
  from public.max_ai_records
  where collection = 'users' and record_id = p_uid
  for update;

  if not found then
    raise exception 'user record not found for paid plan activation';
  end if;

  insert into public.max_ai_records(collection, record_id, data)
  values ('integrations', activation_record_id,
    jsonb_build_object('uid', p_uid, 'paymentId', p_payment_id, 'planId', normalized_plan_id, 'activatedAt', now_ms))
  on conflict (collection, record_id) do nothing;

  if not found then
    return false;
  end if;

  current_subscription := coalesce(user_data->'subscription', '{}'::jsonb);
  processed_ids := case
    when jsonb_typeof(current_subscription->'processedPaymentIds') = 'array'
      then current_subscription->'processedPaymentIds'
    else '[]'::jsonb
  end;

  if current_subscription->>'lastPaymentId' = p_payment_id
     or processed_ids @> jsonb_build_array(p_payment_id) then
    return false;
  end if;

  if coalesce(current_subscription->>'planId','') in (normalized_plan_id, 'VIDEO_PRO')
     and current_subscription->>'status' = 'active' then
    prior_expiry := coalesce(nullif(current_subscription->>'expiresAt', '')::bigint, 0);
  end if;

  started_at_ms := case
    when prior_expiry > now_ms
      then coalesce(nullif(current_subscription->>'startedAt', '')::bigint, now_ms)
    else now_ms
  end;

  next_subscription := jsonb_build_object(
    'planId', normalized_plan_id,
    'status', 'active',
    'startedAt', started_at_ms,
    'expiresAt', greatest(now_ms, prior_expiry) + (p_duration_hours::bigint * 3600000),
    'lastPaymentId', p_payment_id,
    'processedPaymentIds', processed_ids || jsonb_build_array(p_payment_id),
    'cycle', coalesce(nullif(current_subscription->>'cycle', '')::integer, 0) + 1,
    'usage', jsonb_build_object('interactions', 0, 'videos', 0)
  );

  update public.max_ai_records
  set data = jsonb_set(coalesce(user_data, '{}'::jsonb), '{subscription}', next_subscription, true),
      updated_at = now()
  where collection = 'users' and record_id = p_uid;

  return true;
end;
$$;

-- Backward-compatible wrapper for integrations that still call the old single-tier RPC.
create or replace function public.max_ai_activate_paid_plan(
  p_uid text,
  p_payment_id text,
  p_duration_hours integer
) returns boolean
language sql
security definer
set search_path = public, pg_temp
as $$
  select public.max_ai_activate_plan(p_uid, p_payment_id, 'DIAMOND', p_duration_hours);
$$;

create or replace function public.max_ai_consume_usage(
  p_uid text,
  p_metric text,
  p_limit integer,
  p_idempotency_key text
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  user_data jsonb;
  current_subscription jsonb;
  current_usage jsonb;
  used_count integer;
  next_usage jsonb;
  ledger_id text;
begin
  if p_uid is null or length(trim(p_uid)) = 0
     or p_metric not in ('interactions','videos')
     or p_limit is null or p_limit < 1
     or p_idempotency_key is null or length(p_idempotency_key) < 1 or length(p_idempotency_key) > 128 then
    raise exception 'invalid plan usage arguments';
  end if;

  select data into user_data
  from public.max_ai_records
  where collection = 'users' and record_id = p_uid
  for update;

  if not found then
    raise exception 'user record not found for usage';
  end if;

  current_subscription := coalesce(user_data->'subscription', '{}'::jsonb);
  if current_subscription->>'status' not in ('trial','active','owner') then
    return jsonb_build_object('allowed', false, 'reason', 'SUBSCRIPTION_REQUIRED');
  end if;

  ledger_id := 'usage_' || p_idempotency_key;
  if exists (
    select 1 from public.max_ai_records
    where collection = 'integrations' and record_id = ledger_id
  ) then
    current_usage := coalesce(current_subscription->'usage', '{}'::jsonb);
    used_count := coalesce(nullif(current_usage->>p_metric, '')::integer, 0);
    return jsonb_build_object('allowed', true, 'duplicate', true, 'used', used_count, 'limit', p_limit);
  end if;

  current_usage := coalesce(current_subscription->'usage', '{}'::jsonb);
  used_count := coalesce(nullif(current_usage->>p_metric, '')::integer, 0);

  if used_count >= p_limit then
    return jsonb_build_object('allowed', false, 'duplicate', false, 'used', used_count, 'limit', p_limit, 'reason', 'PLAN_QUOTA_EXCEEDED');
  end if;

  insert into public.max_ai_records(collection, record_id, data)
  values ('integrations', ledger_id,
    jsonb_build_object('uid', p_uid, 'metric', p_metric, 'consumedAt', (extract(epoch from clock_timestamp()) * 1000)::bigint))
  on conflict (collection, record_id) do nothing;

  if not found then
    current_usage := coalesce(current_subscription->'usage', '{}'::jsonb);
    used_count := coalesce(nullif(current_usage->>p_metric, '')::integer, 0);
    return jsonb_build_object('allowed', true, 'duplicate', true, 'used', used_count, 'limit', p_limit);
  end if;

  next_usage := jsonb_set(current_usage, array[p_metric], to_jsonb(used_count + 1), true);
  current_subscription := jsonb_set(current_subscription, '{usage}', next_usage, true);

  update public.max_ai_records
  set data = jsonb_set(coalesce(user_data, '{}'::jsonb), '{subscription}', current_subscription, true),
      updated_at = now()
  where collection = 'users' and record_id = p_uid;

  return jsonb_build_object('allowed', true, 'duplicate', false, 'used', used_count + 1, 'limit', p_limit);
end;
$$;

revoke all on function public.max_ai_upsert_record(text,text,jsonb,boolean) from public, anon, authenticated;
revoke all on function public.max_ai_claim_video_project() from public, anon, authenticated;
revoke all on function public.max_ai_activate_plan(text,text,text,integer) from public, anon, authenticated;
revoke all on function public.max_ai_activate_paid_plan(text,text,integer) from public, anon, authenticated;
revoke all on function public.max_ai_consume_usage(text,text,integer,text) from public, anon, authenticated;

grant execute on function public.max_ai_upsert_record(text,text,jsonb,boolean) to service_role;
grant execute on function public.max_ai_claim_video_project() to service_role;
grant execute on function public.max_ai_activate_plan(text,text,text,integer) to service_role;
grant execute on function public.max_ai_activate_paid_plan(text,text,integer) to service_role;
grant execute on function public.max_ai_consume_usage(text,text,integer,text) to service_role;
