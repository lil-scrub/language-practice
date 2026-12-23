//! Google sign-in, limited to the addresses in ALLOWED_EMAILS.

use axum::{
    extract::{Query, Request, State},
    http::{
        header::{CACHE_CONTROL, COOKIE, SET_COOKIE},
        HeaderMap, Method, StatusCode,
    },
    middleware::Next,
    response::{AppendHeaders, Html, IntoResponse, Redirect, Response},
};
use serde::Deserialize;
use sqlx::PgPool;

use crate::{AppError, AppState};

const AUTH_URL: &str = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL: &str = "https://oauth2.googleapis.com/token";
const USERINFO_URL: &str = "https://openidconnect.googleapis.com/v1/userinfo";

const SESSION_COOKIE: &str = "session";
const STATE_COOKIE: &str = "oauth_state";
const SESSION_DAYS: i32 = 30;

/// Who is signed in; `require_login` attaches it to every private request.
#[derive(Clone)]
pub struct User(pub String);

pub enum Auth {
    /// AUTH_DISABLED=1, for local development only.
    Disabled,
    /// Settings are missing, so nobody gets in.
    Unconfigured,
    Google(Google),
}

pub struct Google {
    client_id: String,
    client_secret: String,
    allowed_emails: Vec<String>,
    public_url: String,
    http: reqwest::Client,
}

impl Auth {
    pub fn from_env() -> anyhow::Result<Self> {
        let var = |name| std::env::var(name).ok().filter(|v| !v.trim().is_empty());
        if var("AUTH_DISABLED").as_deref() == Some("1") {
            tracing::warn!("AUTH_DISABLED=1: anyone can use this server");
            return Ok(Self::Disabled);
        }
        let (Some(client_id), Some(client_secret), Some(emails), Some(public_url)) = (
            var("GOOGLE_CLIENT_ID"),
            var("GOOGLE_CLIENT_SECRET"),
            var("ALLOWED_EMAILS"),
            var("PUBLIC_URL"),
        ) else {
            tracing::error!("Google sign-in is not configured: the site is locked");
            return Ok(Self::Unconfigured);
        };
        Ok(Self::Google(Google {
            client_id,
            client_secret,
            allowed_emails: emails
                .split(',')
                .map(|e| e.trim().to_lowercase())
                .filter(|e| !e.is_empty())
                .collect(),
            public_url: public_url.trim_end_matches('/').to_owned(),
            http: reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(10))
                .build()?,
        }))
    }
}

impl Google {
    fn redirect_uri(&self) -> String {
        format!("{}/api/auth/callback", self.public_url)
    }

    fn allows(&self, email: &str) -> bool {
        self.allowed_emails.contains(&email.to_lowercase())
    }

    fn cookie(&self, name: &str, value: &str, max_age: i32) -> String {
        let secure = if self.public_url.starts_with("https://") {
            "; Secure"
        } else {
            ""
        };
        format!("{name}={value}; Path=/; HttpOnly; SameSite=Lax; Max-Age={max_age}{secure}")
    }
}

fn read_cookie<'a>(headers: &'a HeaderMap, name: &str) -> Option<&'a str> {
    headers
        .get_all(COOKIE)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .flat_map(|v| v.split(';'))
        .filter_map(|pair| pair.trim().split_once('='))
        .find(|(key, _)| *key == name)
        .map(|(_, value)| value)
}

/// Postgres generates these UUIDs from its cryptographic random source.
async fn random_token(db: &PgPool) -> sqlx::Result<String> {
    sqlx::query_scalar("SELECT gen_random_uuid()::text || gen_random_uuid()::text")
        .fetch_one(db)
        .await
}

fn page(status: StatusCode, message: &str) -> Response {
    let html = format!(
        "<!doctype html><meta charset=utf-8><meta name=viewport content=\"width=device-width\">\
         <title>Language Practice</title><body style=\"font-family:system-ui;margin:4rem auto;max-width:30rem;padding:0 1rem\">\
         <h1>Language Practice</h1><p>{message}</p>"
    );
    (status, Html(html)).into_response()
}

fn not_configured() -> Response {
    page(
        StatusCode::SERVICE_UNAVAILABLE,
        "Google sign-in isn’t set up yet, so the site is locked.",
    )
}

pub async fn require_login(
    State(state): State<AppState>,
    mut request: Request,
    next: Next,
) -> Result<Response, AppError> {
    let google = match &*state.auth {
        Auth::Disabled => {
            request.extensions_mut().insert(User("local".into()));
            return Ok(next.run(request).await);
        }
        Auth::Unconfigured => return Ok(not_configured()),
        Auth::Google(google) => google,
    };
    if let Some(token) = read_cookie(request.headers(), SESSION_COOKIE) {
        let email: Option<String> = sqlx::query_scalar(
            "SELECT email FROM sessions
             WHERE token_hash = sha256(convert_to($1, 'UTF8')) AND expires_at > now()",
        )
        .bind(token)
        .fetch_optional(&state.db)
        .await?;
        // Checked every time, so removing an address also ends its sessions.
        if let Some(email) = email.filter(|e| google.allows(e)) {
            request.extensions_mut().insert(User(email.to_lowercase()));
            return Ok(next.run(request).await);
        }
    }
    if request.method() == Method::GET && !request.uri().path().starts_with("/api/") {
        return Ok((
            [(CACHE_CONTROL, "no-store")],
            Redirect::to("/api/auth/login"),
        )
            .into_response());
    }
    Ok((StatusCode::UNAUTHORIZED, "sign in required").into_response())
}

pub async fn login(State(state): State<AppState>) -> Result<Response, AppError> {
    let google = match &*state.auth {
        Auth::Disabled => return Ok(Redirect::to("/").into_response()),
        Auth::Unconfigured => return Ok(not_configured()),
        Auth::Google(google) => google,
    };
    let csrf = random_token(&state.db).await?;
    let url = reqwest::Url::parse_with_params(
        AUTH_URL,
        [
            ("client_id", google.client_id.as_str()),
            ("redirect_uri", &google.redirect_uri()),
            ("response_type", "code"),
            ("scope", "openid email"),
            ("state", &csrf),
            ("prompt", "select_account"),
        ],
    )?;
    Ok((
        [
            (SET_COOKIE, google.cookie(STATE_COOKIE, &csrf, 600)),
            (CACHE_CONTROL, "no-store".into()),
        ],
        Redirect::to(url.as_str()),
    )
        .into_response())
}

#[derive(Deserialize)]
pub struct Callback {
    code: Option<String>,
    state: Option<String>,
}

#[derive(Deserialize)]
struct Token {
    access_token: String,
}

#[derive(Deserialize)]
struct UserInfo {
    email: String,
    #[serde(default)]
    email_verified: bool,
}

pub async fn callback(
    State(state): State<AppState>,
    Query(query): Query<Callback>,
    headers: HeaderMap,
) -> Result<Response, AppError> {
    let Auth::Google(google) = &*state.auth else {
        return Ok(Redirect::to("/").into_response());
    };
    let csrf = read_cookie(&headers, STATE_COOKIE).filter(|s| !s.is_empty());
    let (Some(code), true) = (query.code, csrf.is_some() && csrf == query.state.as_deref()) else {
        return Ok(page(
            StatusCode::BAD_REQUEST,
            "Sign-in didn’t finish. <a href=\"/api/auth/login\">Try again</a>",
        ));
    };

    let token: Token = google
        .http
        .post(TOKEN_URL)
        .form(&[
            ("code", code.as_str()),
            ("client_id", &google.client_id),
            ("client_secret", &google.client_secret),
            ("redirect_uri", &google.redirect_uri()),
            ("grant_type", "authorization_code"),
        ])
        .send()
        .await?
        .error_for_status()?
        .json()
        .await?;
    let user: UserInfo = google
        .http
        .get(USERINFO_URL)
        .bearer_auth(token.access_token)
        .send()
        .await?
        .error_for_status()?
        .json()
        .await?;

    if !user.email_verified || !google.allows(&user.email) {
        return Ok(page(
            StatusCode::FORBIDDEN,
            "That Google account doesn’t have access. <a href=\"/api/auth/login\">Use another account</a>",
        ));
    }

    let session = random_token(&state.db).await?;
    sqlx::query("DELETE FROM sessions WHERE expires_at <= now()")
        .execute(&state.db)
        .await?;
    sqlx::query(
        "INSERT INTO sessions (token_hash, email, expires_at)
         VALUES (sha256(convert_to($1, 'UTF8')), $2, now() + make_interval(days => $3))",
    )
    .bind(&session)
    .bind(&user.email)
    .bind(SESSION_DAYS)
    .execute(&state.db)
    .await?;

    Ok((
        AppendHeaders([
            (
                SET_COOKIE,
                google.cookie(SESSION_COOKIE, &session, SESSION_DAYS * 86_400),
            ),
            (SET_COOKIE, google.cookie(STATE_COOKIE, "", 0)),
        ]),
        Redirect::to("/"),
    )
        .into_response())
}

pub async fn logout(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Response, AppError> {
    let Auth::Google(google) = &*state.auth else {
        return Ok(Redirect::to("/").into_response());
    };
    if let Some(token) = read_cookie(&headers, SESSION_COOKIE) {
        sqlx::query("DELETE FROM sessions WHERE token_hash = sha256(convert_to($1, 'UTF8'))")
            .bind(token)
            .execute(&state.db)
            .await?;
    }
    Ok((
        [(SET_COOKIE, google.cookie(SESSION_COOKIE, "", 0))],
        page(
            StatusCode::OK,
            "You’re signed out. <a href=\"/api/auth/login\">Sign in</a>",
        ),
    )
        .into_response())
}
