-- Lets a hunter log an animal that isn't in the list ("Other") and type what it was.
-- species = 'other' and species_other holds the name, e.g. "Snowshoe hare".

alter type public.species_t add value if not exists 'other';

alter table public.harvest_records
  add column if not exists species_other text
    check (species_other is null or char_length(species_other) between 1 and 40);

-- Same as before, plus species_other.
create or replace function public.sync_push(payload jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  days_applied uuid[];
  harvests_applied uuid[];
  obs_applied uuid[];
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  with incoming as (
    select * from jsonb_populate_recordset(null::public.hunt_days, coalesce(payload -> 'hunt_days', '[]'))
  ), up as (
    insert into public.hunt_days as t (id, user_id, party_id, wmu_code, hunt_date, species, hours, updated_at, deleted_at)
    select id, uid, party_id, wmu_code, hunt_date, species, hours, coalesce(updated_at, now()), deleted_at from incoming
    on conflict (id) do update set
      party_id = excluded.party_id, wmu_code = excluded.wmu_code, hunt_date = excluded.hunt_date,
      species = excluded.species, hours = excluded.hours,
      updated_at = excluded.updated_at, deleted_at = excluded.deleted_at
    where t.updated_at < excluded.updated_at
    returning t.id
  )
  select coalesce(array_agg(id), '{}') into days_applied from up;

  with incoming as (
    select * from jsonb_populate_recordset(null::public.harvest_records, coalesce(payload -> 'harvest_records', '[]'))
  ), up as (
    insert into public.harvest_records as t (id, user_id, hunt_day_id, species, species_other, sex, age_class, method,
                                             harvested_at, location, wmu_code, tag_number, photo_path, updated_at, deleted_at)
    select id, uid, hunt_day_id, species, species_other, sex, age_class, method,
           harvested_at, location, wmu_code, tag_number, photo_path, coalesce(updated_at, now()), deleted_at from incoming
    on conflict (id) do update set
      hunt_day_id = excluded.hunt_day_id, species = excluded.species, species_other = excluded.species_other,
      sex = excluded.sex, age_class = excluded.age_class, method = excluded.method, harvested_at = excluded.harvested_at,
      location = excluded.location, wmu_code = excluded.wmu_code, tag_number = excluded.tag_number,
      photo_path = excluded.photo_path, updated_at = excluded.updated_at, deleted_at = excluded.deleted_at
    where t.updated_at < excluded.updated_at
    returning t.id
  )
  select coalesce(array_agg(id), '{}') into harvests_applied from up;

  with incoming as (
    select * from jsonb_populate_recordset(null::public.observations, coalesce(payload -> 'observations', '[]'))
  ), up as (
    insert into public.observations as t (id, user_id, hunt_day_id, species, sex, age_class, count, location, updated_at, deleted_at)
    select id, uid, hunt_day_id, species, sex, age_class, count, location, coalesce(updated_at, now()), deleted_at from incoming
    on conflict (id) do update set
      hunt_day_id = excluded.hunt_day_id, species = excluded.species, sex = excluded.sex,
      age_class = excluded.age_class, count = excluded.count, location = excluded.location,
      updated_at = excluded.updated_at, deleted_at = excluded.deleted_at
    where t.updated_at < excluded.updated_at
    returning t.id
  )
  select coalesce(array_agg(id), '{}') into obs_applied from up;

  return jsonb_build_object(
    'applied', jsonb_build_object(
      'hunt_days', to_jsonb(days_applied),
      'harvest_records', to_jsonb(harvests_applied),
      'observations', to_jsonb(obs_applied)),
    'server_time', now());
end;
$$;
