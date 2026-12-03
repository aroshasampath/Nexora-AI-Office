-- Helper function to seed the initial 10 departments and 8 Cybersecurity business units
-- for a newly created organization. All rows remain editable/archivable by the Owner.
create or replace function seed_default_departments(p_org_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_cyber_id uuid;
begin
  insert into departments (organization_id, name, slug, description) values
    (p_org_id, 'Executive Office', 'executive-office', 'AI CEO, COO, and strategic oversight'),
    (p_org_id, 'Business Development', 'business-development', 'Opportunity discovery and venture planning'),
    (p_org_id, 'Research and Intelligence', 'research-intelligence', 'Market, competitor, and domain research'),
    (p_org_id, 'Cybersecurity', 'cybersecurity', 'VAPT, SOC, GRC, Cloud Security, and Security Research'),
    (p_org_id, 'Software and Technology', 'software-technology', 'Product engineering, SaaS, and architecture'),
    (p_org_id, 'Sales and Client Acquisition', 'sales-acquisition', 'Lead qualification, outreach, and proposals'),
    (p_org_id, 'Marketing and Branding', 'marketing-branding', 'Brand strategy, campaigns, and content'),
    (p_org_id, 'Finance and Accounting', 'finance-accounting', 'Budgets, invoicing, expenses, and profitability'),
    (p_org_id, 'Operations and Human Resources', 'operations-hr', 'Schedules, onboarding, and internal operations'),
    (p_org_id, 'Quality, Legal and Compliance', 'quality-legal-compliance', 'QA, legal review, and policy compliance')
  on conflict (organization_id, slug) do nothing;

  select id into v_cyber_id from departments
    where organization_id = p_org_id and slug = 'cybersecurity';

  if v_cyber_id is not null then
    insert into business_units (organization_id, department_id, name, slug) values
      (p_org_id, v_cyber_id, 'Cybersecurity Business Development', 'cyber-bizdev'),
      (p_org_id, v_cyber_id, 'VAPT', 'vapt'),
      (p_org_id, v_cyber_id, 'SOC and Security Monitoring', 'soc-monitoring'),
      (p_org_id, v_cyber_id, 'GRC and Compliance', 'grc-compliance'),
      (p_org_id, v_cyber_id, 'Cloud Security', 'cloud-security'),
      (p_org_id, v_cyber_id, 'Security Research', 'security-research'),
      (p_org_id, v_cyber_id, 'Client Acquisition', 'cyber-client-acquisition'),
      (p_org_id, v_cyber_id, 'Security Quality Assurance', 'security-qa')
    on conflict (department_id, slug) do nothing;
  end if;
end $$;

