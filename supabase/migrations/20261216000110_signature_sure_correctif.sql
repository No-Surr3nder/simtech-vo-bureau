-- Correctif : en PostgreSQL, la fin de mot s'écrit \y (\b y est un retour arrière) ; une balise <script> passait.
create or replace function public.signature_sure(p_html text) returns boolean
language sql immutable set search_path = '' as $$
  select p_html !~* '<\s*/?\s*(script|iframe|object|embed|form|input|button|link|meta|style|base|svg|math)\y'
     and p_html !~* '\son[a-z]+\s*='
     and p_html !~* '(javascript|vbscript|data)\s*:(?!image/(png|jpe?g|gif|webp);base64,)'
$$;
