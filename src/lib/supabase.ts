import { createClient } from "@supabase/supabase-js";

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "https://eifwvrmoyotgtmvxzzfb.supabase.co";

const supabaseKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_tGVgG52xtPePsVf9xlwLAw_nFpF0n2M";

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    persistSession: false,
  },
});

export const QA_ATTACHMENTS_BUCKET = "qa-attachments";
export const ERP_HOMOLOG_BASE_URL = "https://homolog.erp.gerentemax.com";
