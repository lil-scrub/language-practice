//! Vocab progress: four levels per word, with spaced repetition.

use axum::{
    extract::State,
    http::StatusCode,
    response::{IntoResponse, Response},
    Extension, Json,
};
use serde::{Deserialize, Serialize};

use crate::{auth::User, AppError, AppState};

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

pub async fn list(
    State(state): State<AppState>,
    Extension(user): Extension<User>,
) -> Result<Json<Vec<Progress>>, AppError> {
    let rows = sqlx::query_as(&format!(
        "SELECT {COLUMNS} FROM vocab_progress WHERE email = $1"
    ))
    .bind(&user.0)
    .fetch_all(&state.db)
    .await?;
    Ok(Json(rows))
}

pub async fn answer(
    State(state): State<AppState>,
    Extension(user): Extension<User>,
    Json(answer): Json<Answer>,
) -> Result<Response, AppError> {
    if answer.hanzi.is_empty() || answer.hanzi.chars().count() > 20 {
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
