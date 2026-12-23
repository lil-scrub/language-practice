mod auth;
mod dictionary;
mod vocab;

use std::{net::SocketAddr, sync::Arc};

use axum::{
    extract::State,
    http::StatusCode,
    middleware,
    response::{IntoResponse, Response},
    routing::{delete, get, post},
    Json, Router,
};
use serde::Serialize;
use sqlx::{postgres::PgPoolOptions, PgPool};
use tower_http::{
    services::{ServeDir, ServeFile},
    trace::TraceLayer,
};

#[derive(Clone)]
struct AppState {
    db: PgPool,
    auth: Arc<auth::Auth>,
    dictionary: Arc<dictionary::Dictionary>,
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()),
        )
        .init();

    let database_url = std::env::var("DATABASE_URL")?;
    let db = PgPoolOptions::new()
        .max_connections(5)
        .connect(&database_url)
        .await?;
    sqlx::migrate!("./migrations").run(&db).await?;

    // In production the built frontend is baked into the image; in dev Vite serves it.
    let static_dir = std::env::var("STATIC_DIR").unwrap_or_else(|_| "../frontend/dist".into());
    let spa = ServeDir::new(&static_dir)
        .not_found_service(ServeFile::new(format!("{static_dir}/index.html")));

    let state = AppState {
        db,
        auth: Arc::new(auth::Auth::from_env()?),
        dictionary: Arc::new(dictionary::Dictionary::load()?),
    };

    // Everything here, including the frontend itself, needs a signed-in user.
    let private = Router::new()
        .route("/api/greeting", get(greeting))
        .route("/api/vocab", get(vocab::list))
        .route("/api/vocab/answer", post(vocab::answer))
        .route("/api/vocab/lookup", get(vocab::lookup))
        .route("/api/vocab/new-words", post(vocab::new_words))
        .route("/api/vocab/words", post(vocab::save_word))
        .route("/api/vocab/words/{hanzi}", delete(vocab::remove_word))
        .fallback_service(spa)
        .layer(middleware::from_fn_with_state(
            state.clone(),
            auth::require_login,
        ));

    let public = Router::new()
        .route("/api/health", get(health))
        .route("/api/auth/login", get(auth::login))
        .route("/api/auth/callback", get(auth::callback))
        .route("/api/auth/logout", post(auth::logout));

    let app = public
        .merge(private)
        .layer(TraceLayer::new_for_http())
        .with_state(state);

    let port: u16 = std::env::var("PORT")
        .ok()
        .and_then(|p| p.parse().ok())
        .unwrap_or(3000);
    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    let listener = tokio::net::TcpListener::bind(addr).await?;
    tracing::info!("listening on {addr}");
    axum::serve(listener, app).await?;
    Ok(())
}

#[derive(Serialize)]
struct Health {
    status: &'static str,
}

async fn health(State(state): State<AppState>) -> Result<Json<Health>, AppError> {
    sqlx::query("SELECT 1").execute(&state.db).await?;
    Ok(Json(Health { status: "ok" }))
}

#[derive(Serialize)]
struct Greeting {
    message: String,
}

async fn greeting(State(state): State<AppState>) -> Result<Json<Greeting>, AppError> {
    let message: String = sqlx::query_scalar("SELECT message FROM greetings ORDER BY id LIMIT 1")
        .fetch_one(&state.db)
        .await?;
    Ok(Json(Greeting { message }))
}

struct AppError(anyhow::Error);

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        tracing::error!("{:#}", self.0);
        (StatusCode::INTERNAL_SERVER_ERROR, "internal error").into_response()
    }
}

impl<E: Into<anyhow::Error>> From<E> for AppError {
    fn from(e: E) -> Self {
        Self(e.into())
    }
}
