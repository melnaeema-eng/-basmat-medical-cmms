-- Aggregate only the preventive maintenance jobs visible in this dashboard scope.
create or replace function public.bf_med_ppm_dashboard_weeks(p_org uuid, p_year integer)
returns table(week integer, scheduled bigint, completed bigint, overdue bigint)
language plpgsql stable security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  today date := (now() at time zone 'Asia/Riyadh')::date;
  first_day date;
  next_year date;
  privileged boolean;
begin
  if p_year is null or p_year not between 1900 and 2200 then
    raise exception 'Invalid ISO week year' using errcode = '22023';
  end if;
  first_day := date_trunc('week', make_date(p_year, 1, 4)::timestamp)::date;
  next_year := date_trunc('week', make_date(p_year + 1, 1, 4)::timestamp)::date;
 if actor is null or not exists(select 1 from public.bf_profiles where id=actor and status='active')
 or not exists(select 1 from public.bf_organizations where id=p_org and status='active') then
  raise exception 'Active workspace required' using errcode='42501';
 end if;
 privileged:=public.bf_is_super_admin() or public.bf_company_is_admin(p_org);
 if not privileged and not exists(select 1 from public.bf_acl_user_organizations
    where user_id=actor and organization_id=p_org and is_active) then
  raise exception 'Workspace access required' using errcode='42501';
 end if;
  if not public.bf_acl_has_permission(p_org, 'medical.ppm.view', actor) then
    raise exception 'Preventive maintenance permission required' using errcode = '42501';
  end if;
  return query
 with scope as materialized (
  select distinct p.id project_id,p.client_id,p.contract_id,ps.site_id
  from public.bf_acl_user_projects m
  join public.bf35_projects p on p.id=m.project_id and p.organization_id=p_org
  join public.bf35_project_sites ps on ps.project_id=p.id and ps.organization_id=p.organization_id and ps.client_id=p.client_id
  where m.user_id=actor and m.organization_id=p_org and m.is_active
    and m.module_code in ('shared','medical')
    and (m.site_id is null or m.site_id=ps.site_id)
    and (m.valid_from is null or m.valid_from<=current_date)
    and (m.valid_until is null or m.valid_until>=current_date)
 ), unambiguous as materialized (
  select ps.site_id,ps.client_id,p.contract_id,(array_agg(p.id))[1] project_id
  from public.bf35_project_sites ps
  join public.bf35_projects p on p.id=ps.project_id and p.organization_id=ps.organization_id and p.client_id=ps.client_id
  where ps.organization_id=p_org and p.contract_id is not null
     and exists(select 1 from scope sc where sc.site_id=ps.site_id and sc.client_id=ps.client_id)
  group by ps.site_id,ps.client_id,p.contract_id having count(distinct p.id)=1
 )
  select extract(week from j.due_date)::integer,
         count(*),
         count(*) filter (where j.status in ('completed', 'approved', 'closed')),
         count(*) filter (where j.status not in ('completed', 'approved', 'closed') and j.due_date < today)
  from public.bf_ppm_jobs j
  join public.bf_ppm_plans plan on plan.id = j.plan_id and plan.organization_id = p_org
  left join public.bf_work_orders w on w.id = j.work_order_id and w.organization_id = p_org
  left join unambiguous legacy on legacy.site_id = j.site_id and legacy.client_id = j.client_id
    and legacy.contract_id = plan.contract_id
  where j.organization_id = p_org
    and j.due_date >= first_day and j.due_date < next_year
    and j.status <> 'cancelled'
    and (privileged or exists (
      select 1 from scope sc
      where sc.client_id = j.client_id and sc.site_id = j.site_id
        and sc.project_id = coalesce(w.project_id, plan.project_id, legacy.project_id)
    ))
  group by extract(week from j.due_date)
  order by 1;
end
$$;
revoke all on function public.bf_med_ppm_dashboard_weeks(uuid, integer) from public, anon;
grant execute on function public.bf_med_ppm_dashboard_weeks(uuid, integer) to authenticated;
