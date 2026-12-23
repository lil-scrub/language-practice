CREATE TABLE vocab_progress (
    email         TEXT NOT NULL,
    hanzi         TEXT NOT NULL,
    level         INT NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 4),
    -- Grows with right answers and halves on a wrong one; sets the gap until the next review.
    strength      INT NOT NULL DEFAULT 0,
    seen          INT NOT NULL DEFAULT 0,
    correct       INT NOT NULL DEFAULT 0,
    wrong         INT NOT NULL DEFAULT 0,
    introduced_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    due_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (email, hanzi)
);
