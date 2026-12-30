mod windows_account;
use tauri::Manager;
use tauri_plugin_opener::OpenerExt;
use tauri_plugin_sql::{Migration, MigrationKind};

// Progress persistence schema - mirrors app/src/lib/progressRepository.ts's
// ProgressRepository interface exactly (CardState/SessionSummary), so the
// SQLite-backed implementation is a straight swap for the localStorage one
// with no shape translation needed at the call sites. See DECISIONS.md.
fn migrations() -> Vec<Migration> {
  vec![Migration {
    version: 1,
    description: "create_progress_tables",
    sql: "
      CREATE TABLE card_states (
        map_id TEXT NOT NULL,
        target_id TEXT NOT NULL,
        ease_factor REAL NOT NULL,
        interval INTEGER NOT NULL,
        repetitions INTEGER NOT NULL,
        due_date TEXT NOT NULL,
        last_reviewed_at TEXT NOT NULL,
        PRIMARY KEY (map_id, target_id)
      );
      CREATE TABLE last_session_summaries (
        map_id TEXT PRIMARY KEY,
        total INTEGER NOT NULL,
        perfect INTEGER NOT NULL,
        total_errors INTEGER NOT NULL,
        completed_at TEXT NOT NULL
      );
    ",
    kind: MigrationKind::Up,
  },
  Migration {
    version: 2,
    description: "add_clean_streak",
    // v0.6.0: how often in a row a target was placed right with no mistake
    // (packages/srs, KNOWN_CLEAN_STREAK). Existing rows keep their schedule
    // and start at 0, which reads as "not known yet".
    sql: "ALTER TABLE card_states ADD COLUMN clean_streak INTEGER NOT NULL DEFAULT 0;",
    kind: MigrationKind::Up,
  },
  Migration {
    version: 3,
    description: "add_map_records",
    // v1.1.0: what else a map remembers (progressRepository.ts MapRecords) -
    // the best time on a fully known map (#267) and the mix-ups (#266) - as
    // one JSON record per map, so the next kind needs no new table.
    sql: "
      CREATE TABLE map_records (
        map_id TEXT PRIMARY KEY,
        data TEXT NOT NULL
      );
    ",
    kind: MigrationKind::Up,
  },
  Migration {
    version: 4,
    description: "add_account_progress_journal",
    // One compare-and-swap row commits events, actor metadata and acknowledgements.
    sql: "
      CREATE TABLE account_progress_journal_v1 (
        owner_key TEXT PRIMARY KEY NOT NULL,
        revision INTEGER NOT NULL CHECK (revision >= 1),
        payload TEXT NOT NULL
      );
    ",
    kind: MigrationKind::Up,
  }]
}

#[tauri::command]
fn open_about_link(app: tauri::AppHandle, destination: &str) -> Result<(), String> {
  let url = match destination {
    "play" => "https://diegoami.github.io/Geoclick2027/",
    "source" => "https://github.com/diegoami/Geoclick2027",
    "releases" => "https://github.com/diegoami/Geoclick2027/releases",
    "youtube" => "https://www.youtube.com/playlist?list=PLNl_MybP55PE",
    _ => return Err("Unknown About link".into()),
  };
  app
    .opener()
    .open_url(url, None::<&str>)
    .map_err(|error| error.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_single_instance::init(|app, _, _| {
      if let Some(window) = app.get_webview_window("main") {let _ = window.show();let _ = window.set_focus();}
    }))
    .plugin(tauri_plugin_opener::init())
    .invoke_handler(tauri::generate_handler![
      open_about_link,
      windows_account::windows_account_configuration,
      windows_account::windows_account_begin,
      windows_account::windows_account_login,
      windows_account::windows_account_restore,
      windows_account::windows_account_confirm,
      windows_account::windows_account_cancel,
      windows_account::windows_account_forget
    ])
    .plugin(
      tauri_plugin_sql::Builder::default()
        .add_migrations("sqlite:geoclick.db", migrations())
        .build(),
    )
    .setup(|app| {
      app.manage(windows_account::WindowsAccount::new(app.config().identifier.clone()));
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
}
