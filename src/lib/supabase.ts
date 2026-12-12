// Fallback for TypeScript and static tooling. Metro selects supabase.native.ts
// on native and supabase.web.ts in browser builds before using this file.
export { supabase } from './supabase.native';
