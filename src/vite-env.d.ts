/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_ZALO_OA_ID: string;
  readonly VITE_LOCAL_ZALO_USER_ID?: string;
  readonly VITE_UNLIMITED_SPIN_USER_IDS?: string;
  readonly VITE_ADMIN_USER_IDS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
