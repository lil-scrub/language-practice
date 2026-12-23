//! Each account's vocab words and progress: four levels per word, with spaced repetition.

use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    Extension, Json,
};
use serde::{Deserialize, Serialize};

use crate::{
    auth::User,
    dictionary::{is_hanzi, Dictionary, Entry},
    AppError, AppState,
};

const MAX_LEVEL: i32 = 4;
const MINUTE: i32 = 60;
const DAY: i32 = 24 * 60 * MINUTE;
/// Seconds until the next review, by strength. The first entry is for new and missed words.
const GAPS: [i32; 9] = [
    MINUTE,
    10 * MINUTE,
    DAY,
    3 * DAY,
    7 * DAY,
    14 * DAY,
    30 * DAY,
    60 * DAY,
    120 * DAY,
];

#[derive(Serialize, sqlx::FromRow)]
pub struct Progress {
    hanzi: String,
    level: i32,
    seen: i32,
    correct: i32,
    wrong: i32,
    /// Relative times, so the browser's clock doesn't have to match the server's.
    due_in_ms: i64,
    introduced_ms_ago: i64,
}

const COLUMNS: &str = "hanzi, level, seen, correct, wrong,
    (extract(epoch FROM due_at - now()) * 1000)::bigint AS due_in_ms,
    (extract(epoch FROM now() - introduced_at) * 1000)::bigint AS introduced_ms_ago";

#[derive(Deserialize)]
pub struct Answer {
    hanzi: String,
    correct: bool,
    /// The `seen` count the browser had, so a repeated or stale request isn't counted.
    seen: i32,
}

#[derive(Deserialize)]
pub struct NewWord {
    hanzi: String,
    /// Empty when the word isn't in the dictionary.
    pinyin: String,
    english: String,
}

/// The level, strength and gap in seconds that follow an answer.
fn advance(level: i32, strength: i32, correct: bool) -> (i32, i32, i32) {
    let (level, strength) = match (level, correct) {
        // Level 1 only shows the word, so it doesn't make it any stronger.
        (1, true) => return (2, strength, GAPS[0]),
        (_, true) => (
            (level + 1).min(MAX_LEVEL),
            (strength + 1).min(GAPS.len() as i32 - 1),
        ),
        (_, false) => return ((level - 1).max(1), strength / 2, GAPS[0]),
    };
    (level, strength, GAPS[strength as usize])
}

/// Words every account begins with, with English where the dictionary's first meaning is a poor prompt.
const STARTERS: [(&str, Option<&str>); 20] = [
    ("你好", None),
    ("谢谢", Some("thank you")),
    ("再见", Some("goodbye, bye")),
    ("我", None),
    ("是", Some("to be, is, am, are")),
    ("人", None),
    ("中国", None),
    ("中文", Some("Chinese, Chinese language")),
    ("朋友", None),
    ("老师", None),
    ("学生", None),
    ("名字", None),
    ("今天", None),
    ("明天", None),
    ("水", None),
    ("茶", None),
    ("吃饭", Some("to eat, to have a meal")),
    ("喜欢", None),
    ("女儿", None),
    ("绿色", None),
];

#[derive(Serialize)]
pub struct Word {
    hanzi: String,
    pinyin: String,
    english: String,
    /// Every dictionary meaning for this pronunciation. Any of them is a right answer.
    meanings: Vec<String>,
}

#[derive(sqlx::FromRow)]
struct WordRow {
    hanzi: String,
    pinyin: Option<String>,
    english: Option<String>,
}

impl WordRow {
    /// Fills in whatever the user hasn't changed from the dictionary.
    fn resolve(self, dictionary: &Dictionary) -> Word {
        let mut entries = dictionary.lookup(&self.hanzi);
        let chosen = entries
            .iter()
            .position(|e| Some(&e.pinyin) == self.pinyin.as_ref())
            .unwrap_or(0);
        let entry = (!entries.is_empty()).then(|| entries.swap_remove(chosen));
        let (pinyin, english, meanings) = entry
            .map(|e| (e.pinyin, e.english, e.meanings))
            .unwrap_or_default();
        Word {
            hanzi: self.hanzi,
            pinyin: self.pinyin.unwrap_or(pinyin),
            english: self.english.unwrap_or(english),
            meanings,
        }
    }
}

#[derive(Serialize)]
pub struct Vocab {
    words: Vec<Word>,
    progress: Vec<Progress>,
}

/// Gives an account its first words. Must run before anything else is added to its list.
async fn add_starters(state: &AppState, user: &User) -> Result<(), AppError> {
    let has_words: bool =
        sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM vocab_words WHERE email = $1)")
            .bind(&user.0)
            .fetch_one(&state.db)
            .await?;
    if !has_words {
        let (hanzi, english): (Vec<_>, Vec<_>) = STARTERS.into_iter().unzip();
        sqlx::query(
            "INSERT INTO vocab_words (email, hanzi, english, starter)
             SELECT $1, hanzi, english, true
             FROM unnest($2::text[], $3::text[]) WITH ORDINALITY AS s (hanzi, english, n)
             ORDER BY n ON CONFLICT DO NOTHING",
        )
        .bind(&user.0)
        .bind(hanzi)
        .bind(english)
        .execute(&state.db)
        .await?;
    }
    Ok(())
}

pub async fn list(
    State(state): State<AppState>,
    Extension(user): Extension<User>,
) -> Result<Json<Vocab>, AppError> {
    add_starters(&state, &user).await?;
    // Words the user added come first, so they're also learned first.
    let words: Vec<WordRow> = sqlx::query_as(
        "SELECT hanzi, pinyin, english FROM vocab_words
         WHERE email = $1 AND NOT removed ORDER BY starter, id",
    )
    .bind(&user.0)
    .fetch_all(&state.db)
    .await?;
    let progress = sqlx::query_as(&format!(
        "SELECT {COLUMNS} FROM vocab_progress WHERE email = $1"
    ))
    .bind(&user.0)
    .fetch_all(&state.db)
    .await?;
    Ok(Json(Vocab {
        words: words
            .into_iter()
            .map(|w| w.resolve(&state.dictionary))
            .collect(),
        progress,
    }))
}

#[derive(Deserialize)]
pub struct LookupQuery {
    hanzi: String,
}

#[derive(Serialize)]
struct Lookup {
    hanzi: String,
    entries: Vec<Entry>,
}

pub async fn lookup(State(state): State<AppState>, Query(query): Query<LookupQuery>) -> Response {
    let typed = query.hanzi.trim();
    if !is_hanzi(typed) {
        return StatusCode::BAD_REQUEST.into_response();
    }
    let hanzi = state.dictionary.simplified(typed).to_owned();
    let entries = state.dictionary.lookup(&hanzi);
    Json(Lookup { hanzi, entries }).into_response()
}

/// Grammar words that turn up in most sentences and make poor flashcards.
const SKIPPED: [&str; 24] = [
    "的", "了", "吗", "呢", "吧", "啊", "得", "地", "着", "过", "是", "在", "有", "和", "也", "都",
    "很", "不", "没", "就", "这", "那", "个", "们",
];

#[derive(Deserialize)]
pub struct Notes {
    text: String,
}

/// The words in some notes that aren't in the user's list yet. Doesn't add them.
pub async fn new_words(
    State(state): State<AppState>,
    Extension(user): Extension<User>,
    Json(notes): Json<Notes>,
) -> Result<Json<Vec<Word>>, AppError> {
    add_starters(&state, &user).await?;
    let known: Vec<String> =
        sqlx::query_scalar("SELECT hanzi FROM vocab_words WHERE email = $1 AND NOT removed")
            .bind(&user.0)
            .fetch_all(&state.db)
            .await?;
    let words = state
        .dictionary
        .words_in(&notes.text)
        .into_iter()
        .filter(|w| !known.contains(w) && !SKIPPED.contains(&w.as_str()))
        .map(|hanzi| {
            let row = WordRow {
                hanzi,
                pinyin: None,
                english: None,
            };
            row.resolve(&state.dictionary)
        })
        .collect();
    Ok(Json(words))
}

/// Adds a word, or changes the pinyin and English of one that's already there.
pub async fn save_word(
    State(state): State<AppState>,
    Extension(user): Extension<User>,
    Json(word): Json<NewWord>,
) -> Result<Response, AppError> {
    let english = word.english.trim();
    if !is_hanzi(&word.hanzi)
        || english.is_empty()
        || english.len() > 200
        || word.pinyin.len() > 200
    {
        return Ok(StatusCode::BAD_REQUEST.into_response());
    }
    // Store only what differs from the dictionary.
    let entries = state.dictionary.lookup(&word.hanzi);
    let default = entries.first();
    let pinyin =
        Some(word.pinyin).filter(|p| !p.is_empty() && default.is_none_or(|e| e.pinyin != *p));
    let entry = match &pinyin {
        Some(p) => entries.iter().find(|e| e.pinyin == *p),
        None => default,
    };
    let english = entry
        .is_none_or(|e| e.english != english)
        .then(|| english.to_owned());
    let row: WordRow = sqlx::query_as(
        "INSERT INTO vocab_words (email, hanzi, pinyin, english) VALUES ($1, $2, $3, $4)
         ON CONFLICT (email, hanzi) DO UPDATE
         SET pinyin = excluded.pinyin, english = excluded.english, removed = false
         RETURNING hanzi, pinyin, english",
    )
    .bind(&user.0)
    .bind(&word.hanzi)
    .bind(pinyin)
    .bind(english)
    .fetch_one(&state.db)
    .await?;
    Ok(Json(row.resolve(&state.dictionary)).into_response())
}

/// Hides a word but keeps its progress, in case it's added again.
pub async fn remove_word(
    State(state): State<AppState>,
    Extension(user): Extension<User>,
    Path(hanzi): Path<String>,
) -> Result<StatusCode, AppError> {
    sqlx::query("UPDATE vocab_words SET removed = true WHERE email = $1 AND hanzi = $2")
        .bind(&user.0)
        .bind(&hanzi)
        .execute(&state.db)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn answer(
    State(state): State<AppState>,
    Extension(user): Extension<User>,
    Json(answer): Json<Answer>,
) -> Result<Response, AppError> {
    if !is_hanzi(&answer.hanzi) {
        return Ok(StatusCode::BAD_REQUEST.into_response());
    }
    let mut tx = state.db.begin().await?;
    sqlx::query("INSERT INTO vocab_progress (email, hanzi) VALUES ($1, $2) ON CONFLICT DO NOTHING")
        .bind(&user.0)
        .bind(&answer.hanzi)
        .execute(&mut *tx)
        .await?;
    let (level, strength, seen): (i32, i32, i32) = sqlx::query_as(
        "SELECT level, strength, seen FROM vocab_progress
         WHERE email = $1 AND hanzi = $2 FOR UPDATE",
    )
    .bind(&user.0)
    .bind(&answer.hanzi)
    .fetch_one(&mut *tx)
    .await?;
    if seen == answer.seen {
        let quizzed = level > 1;
        let (level, strength, gap) = advance(level, strength, answer.correct);
        sqlx::query(
            "UPDATE vocab_progress
             SET level = $3, strength = $4, seen = seen + 1,
                 correct = correct + $5, wrong = wrong + $6,
                 due_at = now() + make_interval(secs => $7)
             WHERE email = $1 AND hanzi = $2",
        )
        .bind(&user.0)
        .bind(&answer.hanzi)
        .bind(level)
        .bind(strength)
        .bind(i32::from(quizzed && answer.correct))
        .bind(i32::from(quizzed && !answer.correct))
        .bind(f64::from(gap))
        .execute(&mut *tx)
        .await?;
    }
    let progress: Progress = sqlx::query_as(&format!(
        "SELECT {COLUMNS} FROM vocab_progress WHERE email = $1 AND hanzi = $2"
    ))
    .bind(&user.0)
    .bind(&answer.hanzi)
    .fetch_one(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok(Json(progress).into_response())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn right_answers_climb_levels_and_widen_the_gap() {
        assert_eq!(advance(1, 0, true), (2, 0, MINUTE));
        assert_eq!(advance(2, 0, true), (3, 1, 10 * MINUTE));
        assert_eq!(advance(3, 1, true), (4, 2, DAY));
        assert_eq!(advance(4, 2, true), (4, 3, 3 * DAY));
        assert_eq!(advance(4, 8, true), (4, 8, 120 * DAY));
    }

    #[test]
    fn wrong_answers_drop_a_level_and_come_back_soon() {
        assert_eq!(advance(4, 6, false), (3, 3, MINUTE));
        assert_eq!(advance(2, 0, false), (1, 0, MINUTE));
        assert_eq!(advance(1, 0, false), (1, 0, MINUTE));
    }
}
