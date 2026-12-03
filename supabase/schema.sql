-- ============================================================================
-- InvestCore — Production PostgreSQL Schema for Supabase
-- Run this script directly in the Supabase SQL Editor.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Projects table
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  name text not null,
  description text not null default '',
  template_type text not null check (
    template_type in (
      'real_estate_dev',
      'rental_property',
      'short_term_rental',
      'fix_and_flip',
      'operating_business',
      'financial_investment'
    )
  ),
  country text not null check (country in ('PY', 'US', 'ES', 'BR', 'AR', 'MX', 'CO', 'CL', 'UY')),
  currency text not null check (currency in ('PYG', 'USD', 'EUR', 'BRL', 'ARS', 'MXN', 'COP', 'CLP', 'UYU')),
  start_date text not null, -- Format: YYYY-MM
  discount_rate_annual numeric(8, 4) not null default 12.0000,
  inflation_rate_annual numeric(8, 4),
  benchmark_rate_annual numeric(8, 4),
  tax_rate_reference numeric(8, 4) not null default 10.0000,
  vat_rate_reference numeric(8, 4) not null default 10.0000,
  apply_income_tax boolean not null default false,
  equity_invested numeric(18, 2),
  property_value numeric(18, 2),
  debt_amount numeric(18, 2),
  loan_rate_annual numeric(8, 4),
  loan_term_months integer,
  loan_grace_months integer default 0,
  fixed_monthly_costs numeric(18, 2),
  adjust_fixed_costs_for_inflation boolean not null default true,
  variable_margin_ratio numeric(8, 6),
  commercial_variable_cost_percent numeric(8, 4) default 0,
  product_mix jsonb,
  cap_table jsonb,
  template_params jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Cashflow periods table (Planned vs. Actual per month)
create table if not exists public.cashflow_periods (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  period_index integer not null check (period_index >= 0),
  label text not null,
  planned_inflow numeric(18, 2) not null default 0,
  planned_outflow numeric(18, 2) not null default 0,
  actual_inflow numeric(18, 2),
  actual_outflow numeric(18, 2),
  is_capex boolean not null default false,
  status text not null default 'open' check (status in ('open', 'closed')),
  notes text not null default '',
  loan_disbursement numeric(18, 2) not null default 0,
  escrow_capex_used numeric(18, 2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, period_index)
);

-- 3. Exchange rates table (Base USD = 1.0)
create table if not exists public.exchange_rates (
  currency text primary key check (currency in ('PYG', 'USD', 'EUR', 'BRL', 'ARS', 'MXN', 'COP', 'CLP', 'UYU')),
  rate_per_usd numeric(18, 6) not null check (rate_per_usd > 0),
  updated_at timestamptz not null default now()
);

insert into public.exchange_rates (currency, rate_per_usd) values
  ('USD', 1.000000),
  ('PYG', 7850.000000),
  ('EUR', 0.920000),
  ('BRL', 5.850000),
  ('ARS', 1050.000000),
  ('MXN', 18.200000),
  ('COP', 4150.000000),
  ('CLP', 945.000000),
  ('UYU', 40.500000)
on conflict (currency) do nothing;

-- 4. Indexes for fast portfolio & period lookups
create index if not exists idx_projects_user_id on public.projects(user_id);
create index if not exists idx_projects_updated_at on public.projects(updated_at desc);
create index if not exists idx_cashflow_periods_project_idx
  on public.cashflow_periods(project_id, period_index);

-- 5. Automatic updated_at trigger
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_projects_updated_at on public.projects;
create trigger trg_projects_updated_at
  before update on public.projects
  for each row execute function public.handle_updated_at();

drop trigger if exists trg_cashflow_periods_updated_at on public.cashflow_periods;
create trigger trg_cashflow_periods_updated_at
  before update on public.cashflow_periods
  for each row execute function public.handle_updated_at();

-- 6. Row Level Security (RLS)
alter table public.projects enable row level security;
alter table public.cashflow_periods enable row level security;
alter table public.exchange_rates enable row level security;

-- Projects policies: authenticated owners manage their own rows;
-- if user_id is null (workspace demo rows), allow access for anon/authenticated.
create policy "projects_select_policy"
  on public.projects for select
  using (auth.uid() = user_id or user_id is null);

create policy "projects_insert_policy"
  on public.projects for insert
  with check (auth.uid() = user_id or user_id is null);

create policy "projects_update_policy"
  on public.projects for update
  using (auth.uid() = user_id or user_id is null);

create policy "projects_delete_policy"
  on public.projects for delete
  using (auth.uid() = user_id or user_id is null);

-- Cashflow periods inherit ownership from parent project
create policy "cashflow_periods_all_policy"
  on public.cashflow_periods for all
  using (
    exists (
      select 1 from public.projects p
      where p.id = cashflow_periods.project_id
        and (p.user_id = auth.uid() or p.user_id is null)
    )
  )
  with check (
    exists (
      select 1 from public.projects p
      where p.id = cashflow_periods.project_id
        and (p.user_id = auth.uid() or p.user_id is null)
    )
  );

create policy "exchange_rates_read_policy"
  on public.exchange_rates for select
  using (true);

create policy "exchange_rates_write_policy"
  on public.exchange_rates for update
  using (true);
