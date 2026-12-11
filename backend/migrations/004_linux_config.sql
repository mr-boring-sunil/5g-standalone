CREATE TABLE linux_configuration_history (
    job_id integer PRIMARY KEY REFERENCES jobs(id),
    actor_id integer NOT NULL REFERENCES users(id),
    operation jsonb NOT NULL,
    before_state jsonb,
    after_state jsonb,
    outcome text NOT NULL DEFAULT 'pending',
    recorded_at timestamptz NOT NULL DEFAULT now(),
    completed_at timestamptz
);
