# Toy Studio for Windows

Toy Studio is a small editor for the Toy language. Its interface is English, the syntax checker runs the local `toy.exe`, and the smart completion is a small rule-based feature built into the app. It has no AI model, server, or network dependency.

## Folder layout

```text
ToyEditorSetup/
├── WindowsApp/       toy-studio.exe and toy.exe live together here
├── TauriEditor/      Tauri, Rust, and frontend source files
└── LinuxToy/         Makefile, ast.c, ast.h, toy.l, toy.y
```

## Build the Toy interpreter on Fedora

Copy the five files from `LinuxToy` into your existing `~/toy` folder on Fedora. Keep your `factorial.toy` there; it does not need to be copied.

Install the tools once:

```bash
sudo dnf install gcc make flex bison mingw64-gcc
```

Then build the Windows executable:

```bash
cd ~/toy
make clean
make windows
```

This creates `~/toy/toy.exe`. Copy that file manually to `ToyEditorSetup/WindowsApp`, next to `toy-studio.exe`. Fedora is only used to build the interpreter. Toy Studio does not connect to Fedora or transfer your source code.

## Build Toy Studio on Windows

Install Rust for the MSVC target, Node.js with npm, and Microsoft's C++ Build Tools with **Desktop development with C++** selected. Tauri uses WebView2; Windows 10 version 1803 and newer generally already include its runtime. See the [official Tauri Windows prerequisites](https://v2.tauri.app/start/prerequisites/).

Open PowerShell in `ToyEditorSetup/TauriEditor` and run:

```powershell
npm install
npm run tauri build
```

The app executable is created under `TauriEditor/src-tauri/target/release/toy-studio.exe`. Copy it to `ToyEditorSetup/WindowsApp/toy-studio.exe`, next to `toy.exe`.

To work on the app without building an installer, use `npm run tauri dev` in the same folder.

## Run

Double-click `WindowsApp/toy-studio.exe`. The editor checks after each change and draws error underlines on the affected lines. The Run button is enabled only after a successful check. Click a problem to jump to its line.

When Toy Studio opens, its welcome screen shows runnable examples and the command guide. Select an example and choose **Open example** to load it into the editor. The **Examples & Commands** button reopens that screen. Standalone `.toy` copies are in `WindowsApp/Examples`, and the printable command list is `WindowsApp/TOY_COMMANDS.txt`.

The local completion provides common Toy keywords, declared variable names, and a few statement templates. A dim inline preview appears at the caret; press **Tab** to accept it. If there is no inline preview, **Tab** opens a list of relevant choices; press **Tab** again to insert the selected choice. It is deterministic editor assistance rather than generative AI.

For `read` statements, enter input under **Program Input**. Program output appears in the bottom panel.

## Files to understand

- `TauriEditor/src/main.js` connects the editor interface, checks, and run button.
- `TauriEditor/src/examples.js` lists the examples shown at startup.
- `TauriEditor/examples/` contains the standalone `.toy` examples.
- `TauriEditor/docs/TOY_COMMANDS.txt` documents the supported language syntax.
- `TauriEditor/src/editor.js` configures CodeMirror, diagnostics, and Tab acceptance.
- `TauriEditor/src/suggestions.js` contains the offline completion rules.
- `TauriEditor/src/completions.js` supplies the Tab-opened completion list.
- `TauriEditor/src/toy-language.js` provides Toy syntax colors.
- `TauriEditor/src/ghost-completion.js` draws the inline preview.
- `TauriEditor/src-tauri/src/toy.rs` calls the adjacent `toy.exe` and parses its messages.
- `TauriEditor/src-tauri/src/lib.rs` exposes the local check and run commands to the interface.

The Toy grammar currently supports `i32`, `f32`, `str`, assignments, expressions, `if`, `else`, `while`, `print`, and `read`. `for`, nested block scopes, functions, and C or bytecode generation are not implemented in the supplied Toy interpreter.
