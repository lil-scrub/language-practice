CREATE TABLE vocab_words (
    id      BIGSERIAL PRIMARY KEY,
    email   TEXT NOT NULL,
    hanzi   TEXT NOT NULL,
    -- NULL means use the dictionary's.
    pinyin  TEXT,
    english TEXT,
    -- One of the words every account begins with.
    starter BOOLEAN NOT NULL DEFAULT false,
    removed BOOLEAN NOT NULL DEFAULT false,
    UNIQUE (email, hanzi)
);
