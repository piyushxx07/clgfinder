grant usage on schema public to service_role;
grant select, insert, update, delete
  on public.rag_documents, public.rag_chunks
  to service_role;
