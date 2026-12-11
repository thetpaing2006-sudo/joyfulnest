CREATE TABLE IF NOT EXISTS drive_request_budget(scope TEXT NOT NULL,bucket INTEGER NOT NULL,period INTEGER NOT NULL,requests INTEGER NOT NULL CHECK(requests>=0),PRIMARY KEY(scope,bucket,period));
CREATE INDEX IF NOT EXISTS drive_budget_bucket_idx ON drive_request_budget(bucket);
