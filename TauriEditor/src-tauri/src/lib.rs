mod toy;

#[tauri::command]
async fn check_toy(source: String) -> Result<toy::CheckResult, String> {
    tauri::async_runtime::spawn_blocking(move || toy::check(&source))
        .await
        .map_err(|error| format!("Could not check the source: {error}"))?
}

#[tauri::command]
async fn run_toy(source: String, input: String) -> Result<toy::RunResult, String> {
    tauri::async_runtime::spawn_blocking(move || toy::run(&source, &input))
        .await
        .map_err(|error| format!("Could not run the program: {error}"))?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![check_toy, run_toy])
        .run(tauri::generate_context!())
        .expect("Toy Studio failed to start");
}
