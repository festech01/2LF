-- Rebrand the original workspace, preserving custom names and uploaded images.
update public.workspace_brand
 set name='Dynamic Farmhaus', revision=revision+1
 where id=1 and name='2LF Integrated Farms' and (to_jsonb(workspace_brand)->>'company_id' is null
 or to_jsonb(workspace_brand)->>'company_id'='00000000-0000-0000-0000-000000000000');
