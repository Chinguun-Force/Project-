-- Public bucket for map region packs (PMTiles). Read via public URL with HTTP Range;
-- writes only with the service role (no client INSERT/UPDATE policies).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('map-tiles', 'map-tiles', true, 52428800, array['application/octet-stream', 'application/vnd.pmtiles'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
