begin;
grant insert(month_start,metrics_snapshot,narrative,model_name,generated_by) on public.investor_reports to authenticated;
create policy report_save on public.investor_reports for insert to authenticated
with check (farm_private.admin_ok() and generated_by=auth.uid());
commit;
