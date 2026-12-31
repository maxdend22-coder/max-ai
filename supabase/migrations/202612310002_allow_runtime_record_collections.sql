alter table public.max_ai_records
  drop constraint if exists max_ai_records_collection_check;

alter table public.max_ai_records
  add constraint max_ai_records_collection_check check (collection in (
    'users','subscriptions','chatSessions','memories','videoProjects',
    'videoLocalAttempts','softwareProjects','payments','settings',
    'integrations','appConfig','ownerIntegrations'
  ));
