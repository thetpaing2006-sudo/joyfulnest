-- Album stories and book presentation metadata.
ALTER TABLE family_memory_albums ADD COLUMN about_notes TEXT;
ALTER TABLE family_memory_albums ADD COLUMN moment_date TEXT;
ALTER TABLE family_memory_albums ADD COLUMN book_style TEXT NOT NULL DEFAULT 'classic';

-- Optional user-correctable date for each individual photo in a book.
ALTER TABLE family_media ADD COLUMN photo_date TEXT;
