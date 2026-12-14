ALTER TABLE email_quota_attempts ADD COLUMN outcome TEXT CHECK(outcome IN ('accepted','unavailable','unknown','rejected'));
ALTER TABLE email_quota_attempts ADD COLUMN http_status INTEGER CHECK(http_status BETWEEN 100 AND 599);
