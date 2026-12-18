/* BD INCOME — configuration.
   Supabase free project "bd-income" (Singapore) is connected below.
   The publishable (anon) key is safe to publish: row-level security +
   server functions protect the data. Never put the secret/service_role
   key here. See README-BN.md. */
window.BD_CONFIG = {
  /* Public site address. Referral share links use this inside the APK
     (where the page address is a file:// path) and on localhost. */
  siteUrl: 'https://amar-jersey.com',
  SUPABASE_URL: 'https://rmrxthzlpsxyvylxlymm.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_QcJPdgWmNuj1mKcgELGGaA_Y_WcXKfL',
  /* Web Push VAPID PUBLIC key (safe to publish). Empty = push
     notifications disabled/hidden. The matching PRIVATE key must
     only ever live in Supabase Edge Function secrets + the private
     settings table — never in this file. The app also reads the
     public key from the database (bd_my_state.pushPublicKey), so
     setting it via bd_admin_set_push_config is enough; this value
     is only a fallback. See README-BN.md "Push notification". */
  vapidPublicKey: ''
};
