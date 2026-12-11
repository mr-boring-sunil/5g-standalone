CREATE TABLE performance_rules (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    metric_id text NOT NULL,
    series text,
    direction text NOT NULL CHECK (direction IN ('above','below')),
    threshold double precision NOT NULL,
    hold_seconds integer NOT NULL CHECK (hold_seconds BETWEEN 0 AND 86400),
    enabled boolean NOT NULL DEFAULT true,
    revision integer NOT NULL DEFAULT 1
);
CREATE TABLE performance_alerts (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    rule_id integer NOT NULL REFERENCES performance_rules(id),
    series text NOT NULL,
    opened_at timestamptz NOT NULL,
    opened_value double precision NOT NULL,
    rule_snapshot jsonb NOT NULL,
    closed_at timestamptz,
    close_reason text
);
CREATE UNIQUE INDEX performance_alerts_active ON performance_alerts(rule_id,series) WHERE closed_at IS NULL;
CREATE TABLE performance_rule_state (
    rule_id integer NOT NULL REFERENCES performance_rules(id) ON DELETE CASCADE,
    series text NOT NULL,
    evaluated_at timestamptz NOT NULL,
    pending_since timestamptz,
    available boolean NOT NULL,
    PRIMARY KEY (rule_id,series)
);
