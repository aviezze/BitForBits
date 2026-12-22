-- Enforce the upload rules on the server too, not just in the form:
-- at most 5 MB per file, and only JPG, PNG, WebP or PDF.
UPDATE storage.buckets
SET file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
WHERE id = 'complaint-files';
