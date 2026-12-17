-- Existing installations only. Verify quotes.sent_at is absent before running once.
ALTER TABLE quotes
ADD COLUMN sent_at TIMESTAMP NULL DEFAULT NULL;
