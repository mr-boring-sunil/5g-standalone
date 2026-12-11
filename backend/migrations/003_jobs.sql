CREATE TABLE jobs (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    owner_id integer NOT NULL REFERENCES users(id),
    kind text NOT NULL,
    status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','succeeded','failed')),
    revision integer NOT NULL DEFAULT 1,
    error_code text,
    created_at timestamptz NOT NULL DEFAULT now(),
    started_at timestamptz,
    finished_at timestamptz,
    lease_until timestamptz
);
CREATE INDEX jobs_pending ON jobs (status, id) WHERE status IN ('queued','running');
CREATE TABLE job_logs (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    job_id integer NOT NULL REFERENCES jobs(id),
    message varchar(256) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX job_logs_job_id ON job_logs (job_id, id);
