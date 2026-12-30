create or replace function public.max_ai_activate_paid_plan(
  p_uid text,
  p_payment_id text,
  p_duration_hours integer
) returns boolean
language plpgsql
security definer
set search_path = public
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
begin
  if p_uid is null or length(trim(p_uid)) = 0
     or p_payment_id is null or length(trim(p_payment_id)) = 0
     or length(p_payment_id) > 128
     or p_duration_hours is null or p_duration_hours < 1 or p_duration_hours > 8760 then
    raise exception 'invalid paid plan activation arguments';
  end if;

  activation_record_id := 'payment_activation_' || p_payment_id;

  insert into public.max_ai_records(collection, record_id, data)
  values ('integrations', activation_record_id,
    jsonb_build_object('uid', p_uid, 'paymentId', p_payment_id, 'activatedAt', now_ms))
  on conflict (collection, record_id) do nothing;

  if not found then
    return false;
  end if;

  select data into user_data
  from public.max_ai_records
  where collection = 'users' and record_id = p_uid
  for update;

  if not found then
    raise exception 'user record not found for paid plan activation';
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

  if current_subscription->>'planId' = 'VIDEO_PRO'
     and current_subscription->>'status' = 'active' then
    prior_expiry := coalesce(nullif(current_subscription->>'expiresAt', '')::bigint, 0);
  end if;

  started_at_ms := case
    when prior_expiry > now_ms
      then coalesce(nullif(current_subscription->>'startedAt', '')::bigint, now_ms)
    else now_ms
  end;

  next_subscription := jsonb_build_object(
    'planId', 'VIDEO_PRO',
    'status', 'active',
    'startedAt', started_at_ms,
    'expiresAt', greatest(now_ms, prior_expiry) + (p_duration_hours::bigint * 3600000),
    'lastPaymentId', p_payment_id,
    'processedPaymentIds', processed_ids || jsonb_build_array(p_payment_id),
    'cycle', coalesce(nullif(current_subscription->>'cycle', '')::integer, 0)
  );

  update public.max_ai_records
  set data = jsonb_set(coalesce(user_data, '{}'::jsonb), '{subscription}', next_subscription, true),
      updated_at = now()
  where collection = 'users' and record_id = p_uid;

  return true;
end;
$$;

revoke all on function public.max_ai_activate_paid_plan(text, text, integer) from public, anon, authenticated;
grant execute on function public.max_ai_activate_paid_plan(text, text, integer) to service_role;
