use serde::Serialize;
use std::io::Write;
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};

static NEXT_FILE: AtomicU64 = AtomicU64::new(0);

fn hidden_command(executable: PathBuf) -> Command {
    let mut command = Command::new(executable);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    command
}

#[derive(Serialize)]
pub struct Diagnostic {
    line: Option<usize>,
    message: String,
}

#[derive(Serialize)]
pub struct CheckResult {
    valid: bool,
    diagnostics: Vec<Diagnostic>,
}

#[derive(Serialize)]
pub struct RunResult {
    succeeded: bool,
    output: String,
    diagnostics: Vec<Diagnostic>,
}

fn executable_path() -> Result<PathBuf, String> {
    let app = std::env::current_exe().map_err(|e| format!("Could not locate Toy Studio: {e}"))?;
    let path = app
        .parent()
        .unwrap_or_else(|| std::path::Path::new("."))
        .join("toy.exe");
    if path.is_file() {
        Ok(path)
    } else {
        Err(format!(
            "toy.exe was not found beside Toy Studio. Expected: {}",
            path.display()
        ))
    }
}

fn source_file(source: &str) -> Result<PathBuf, String> {
    let id = NEXT_FILE.fetch_add(1, Ordering::Relaxed);
    let path = std::env::temp_dir().join(format!("toy-studio-{}-{id}.toy", std::process::id()));
    std::fs::write(&path, source).map_err(|e| format!("Could not create temporary source: {e}"))?;
    Ok(path)
}

fn parse_diagnostics(text: &str, success: bool) -> Vec<Diagnostic> {
    let mut items = Vec::new();
    for raw in text.lines().map(str::trim).filter(|line| !line.is_empty()) {
        if let Some((prefix, message)) = raw.split_once(':') {
            if let Some(line) = prefix
                .strip_prefix("line ")
                .and_then(|n| n.trim().parse().ok())
            {
                items.push(Diagnostic {
                    line: Some(line),
                    message: message.trim().to_string(),
                });
                continue;
            }
        }
        items.push(Diagnostic {
            line: None,
            message: raw.to_string(),
        });
    }
    if !success && items.is_empty() {
        items.push(Diagnostic {
            line: None,
            message: "Toy exited with an error.".into(),
        });
    }
    items
}

pub fn check(source: &str) -> Result<CheckResult, String> {
    let executable = executable_path()?;
    let file = source_file(source)?;
    let output = hidden_command(executable)
        .arg("--check")
        .arg(&file)
        .output()
        .map_err(|e| format!("Could not start toy.exe: {e}"));
    let _ = std::fs::remove_file(file);
    let output = output?;
    let mut text = String::from_utf8_lossy(&output.stderr).into_owned();
    text.push_str(&String::from_utf8_lossy(&output.stdout));
    Ok(CheckResult {
        valid: output.status.success(),
        diagnostics: parse_diagnostics(&text, output.status.success()),
    })
}

pub fn run(source: &str, input: &str) -> Result<RunResult, String> {
    let executable = executable_path()?;
    let file = source_file(source)?;
    let mut child = hidden_command(executable)
        .arg(&file)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Could not start toy.exe: {e}"))?;
    if let Some(mut stdin) = child.stdin.take() {
        stdin
            .write_all(input.as_bytes())
            .map_err(|e| format!("Could not provide program input: {e}"))?;
    }
    let result = child
        .wait_with_output()
        .map_err(|e| format!("Could not read Toy output: {e}"));
    let _ = std::fs::remove_file(file);
    let output = result?;
    let stdout = String::from_utf8_lossy(&output.stdout).into_owned();
    let stderr = String::from_utf8_lossy(&output.stderr).into_owned();
    Ok(RunResult {
        succeeded: output.status.success(),
        output: stdout,
        diagnostics: parse_diagnostics(&stderr, output.status.success()),
    })
}
