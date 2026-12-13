import { supabase } from '@/lib/supabase';

const COMPANY_COLUMNS = 'id, display_name, company_type, website, phone, email, description';

export type Company = {
  id: string;
  displayName: string;
  companyType: string | null;
  website: string | null;
  phone: string | null;
  email: string | null;
  description: string | null;
};

type CompanyRow = {
  id: string;
  display_name: string;
  company_type: string | null;
  website: string | null;
  phone: string | null;
  email: string | null;
  description: string | null;
};

export type CompanyMember = {
  userId: string;
  email: string;
  role: 'owner' | 'editor' | 'viewer';
  grantedAt: string;
};

type CompanyMemberRow = {
  user_id: string;
  email: string;
  role: CompanyMember['role'];
  granted_at: string;
};

function toCompany(row: CompanyRow): Company {
  return {
    id: row.id,
    displayName: row.display_name,
    companyType: row.company_type,
    website: row.website,
    phone: row.phone,
    email: row.email,
    description: row.description,
  };
}

function toMember(row: CompanyMemberRow): CompanyMember {
  return {
    userId: row.user_id,
    email: row.email,
    role: row.role,
    grantedAt: row.granted_at,
  };
}

export async function searchCompanies(query = ''): Promise<Company[]> {
  const { data, error } = await supabase.rpc('search_companies', {
    p_query: query.trim(),
    p_limit: 10,
  });
  if (error) throw error;
  return (data as CompanyRow[]).map(toCompany);
}

export async function listPublicCompanies(
  query = '',
  limit = 10,
  tradeFilter: string | null = null
): Promise<Company[]> {
  const directRequest = (async () => {
    let request = supabase
      .from('companies')
      .select(COMPANY_COLUMNS)
      .is('archived_at', null);
    if (tradeFilter) request = request.eq('company_type', tradeFilter);
    request = request.order('created_at', { ascending: false }).limit(limit);

    const term = query.trim().replace(/[\\%,()]/g, (character) => `\\\\${character}`);
    if (term) {
      request = request.or(
        `display_name.ilike.%${term}%,phone.ilike.%${term}%,email.ilike.%${term}%`
      );
    }

    const { data, error } = await request.returns<CompanyRow[]>();
    if (error) throw error;
    return data.map(toCompany);
  })();

  const [directResult, rpcResult] = await Promise.allSettled([directRequest, searchCompanies(query)]);
  const companiesById = new Map<string, Company>();
  if (directResult.status === 'fulfilled') {
    for (const company of directResult.value) companiesById.set(company.id, company);
  }
  if (rpcResult.status === 'fulfilled') {
    for (const company of rpcResult.value) {
      if (!tradeFilter || company.companyType === tradeFilter) companiesById.set(company.id, company);
    }
  }

  if (companiesById.size) return [...companiesById.values()].slice(0, limit);
  if (directResult.status === 'rejected' && rpcResult.status === 'rejected') {
    const directError = directResult.reason instanceof Error ? directResult.reason.message : String(directResult.reason);
    const rpcError = rpcResult.reason instanceof Error ? rpcResult.reason.message : String(rpcResult.reason);
    throw new Error(`Could not load companies. Direct query: ${directError}. Search query: ${rpcError}`);
  }
  return [];
}

/** Returns shared company metadata linked to the signed-in user's private snaps. */
export async function listMySnapCompanies(snapIds: string[]): Promise<{ snapId: string; company: Company }[]> {
  if (!snapIds.length) return [];

  const { data: links, error: linkError } = await supabase
    .from('snap_company_links')
    .select('snap_id, company_id')
    .in('snap_id', snapIds)
    .returns<{ snap_id: string; company_id: string }[]>();
  if (linkError) throw linkError;
  if (!links.length) return [];

  const companyIds = [...new Set(links.map((link) => link.company_id))];
  const { data: rows, error: companyError } = await supabase
    .from('companies')
    .select('id, display_name, company_type, website, phone, email, description')
    .in('id', companyIds)
    .returns<CompanyRow[]>();
  if (companyError) throw companyError;

  const companies = new Map(rows.map((row) => [row.id, toCompany(row)]));
  return links.flatMap((link) => {
    const company = companies.get(link.company_id);
    return company ? [{ snapId: link.snap_id, company }] : [];
  });
}

export async function getCompany(companyId: string): Promise<Company | null> {
  const { data, error } = await supabase
    .from('companies')
    .select('id, display_name, company_type, website, phone, email, description')
    .eq('id', companyId)
    .maybeSingle()
    .returns<CompanyRow>();
  if (error) throw error;
  return data ? toCompany(data) : null;
}

export async function listCompanyMembers(companyId: string): Promise<CompanyMember[]> {
  const { data, error } = await supabase.rpc('get_company_members', {
    p_company_id: companyId,
  });
  if (error) throw error;
  return (data as CompanyMemberRow[]).map(toMember);
}

export async function shareCompany(
  companyId: string,
  email: string,
  role: 'editor' | 'viewer' = 'viewer'
) {
  const { error } = await supabase.rpc('share_company', {
    p_company_id: companyId,
    p_email: email.trim(),
    p_role: role,
  });
  if (error) throw error;
}

export async function revokeCompanyAccess(companyId: string, userId: string) {
  const { error } = await supabase.rpc('revoke_company_access', {
    p_company_id: companyId,
    p_user_id: userId,
  });
  if (error) throw error;
}

/** Returns only this user's private snaps linked to the shared company. */
export async function listMyCompanySnapIds(companyId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('snap_company_links')
    .select('snap_id')
    .eq('company_id', companyId)
    .returns<{ snap_id: string }[]>();
  if (error) throw error;
  return data.map((row) => row.snap_id);
}
