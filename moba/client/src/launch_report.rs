//! The launch journal: how far this run got and what stopped it.
//!
//! `IntroActivity` names a private file in `RUNEFALL_JOURNAL` and reads it on the
//! next launch. A run that failed before the menu, or hit a fatal error, is
//! reported to the player there, who can share the text or open in safe mode
//! (`RUNEFALL_SAFE=1`: lowest graphics).
//! Nothing is sent anywhere by the game.
use std::{io::Write, path::PathBuf, sync::OnceLock};

use bevy::{
    prelude::*,
    render::{
        RenderPlugin,
        error_handler::{ErrorType, RenderErrorHandler, RenderErrorPolicy},
        renderer::RenderAdapterInfo,
        settings::{RenderCreation, WgpuFeatures, WgpuLimits, WgpuSettings},
    },
};

const JOURNAL_ENV: &str = "RUNEFALL_JOURNAL";
const SAFE_ENV: &str = "RUNEFALL_SAFE";
/// A repeating render error must not fill the phone's storage.
const MAX_IGNORED: usize = 12;

static JOURNAL: OnceLock<PathBuf> = OnceLock::new();

/// Starts the journal and records every panic. Call once, first in `main`.
pub(crate) fn begin() {
    let Some(path) = std::env::var_os(JOURNAL_ENV).filter(|path| !path.is_empty()) else {
        return;
    };
    if JOURNAL.set(path.into()).is_err() {
        return;
    }
    if let Some(path) = JOURNAL.get() {
        let _ = std::fs::write(path, "");
    }
    stage("start", env!("CARGO_PKG_VERSION"));
    let previous = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        error(&info.to_string());
        previous(info);
    }));
}

pub(crate) fn safe_mode() -> bool {
    std::env::var(SAFE_ENV).as_deref() == Ok("1")
}

fn write(line: &str) {
    let Some(path) = JOURNAL.get() else { return };
    if let Ok(mut file) = std::fs::OpenOptions::new().append(true).open(path) {
        let _ = writeln!(file, "{line}");
    }
}

fn one_line(text: &str) -> String {
    text.split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .take(900)
        .collect()
}

pub(crate) fn stage(name: &str, detail: &str) {
    write(one_line(&format!("stage {name} {detail}")).trim_end());
}

fn error(text: &str) {
    write(&format!("error {}", one_line(text)));
}

/// A render error the game plays on with. It may repeat every frame.
fn ignored(text: &str) {
    static COUNT: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);
    if COUNT.fetch_add(1, std::sync::atomic::Ordering::Relaxed) < MAX_IGNORED {
        write(&format!("ignored {}", one_line(text)));
    }
}

/// The renderer a phone gets. Every optional feature of a mobile driver (binding
/// arrays, ray queries, mesh shaders) is a chance to crash at start and none is
/// needed, so only texture compression stays on, within wgpu's portable limits.
pub(crate) fn phone_renderer() -> RenderPlugin {
    let wanted = WgpuFeatures::TEXTURE_COMPRESSION_ASTC
        | WgpuFeatures::TEXTURE_COMPRESSION_ETC2
        | WgpuFeatures::TEXTURE_COMPRESSION_BC;
    RenderPlugin {
        render_creation: RenderCreation::Automatic(Box::new(WgpuSettings {
            disabled_features: Some(!wanted),
            constrained_limits: Some(WgpuLimits::default()),
            ..default()
        })),
        ..default()
    }
}

/// Whether [`phone_renderer`] applies; a QA desktop opts in to test the same path.
pub(crate) fn uses_phone_renderer() -> bool {
    cfg!(target_os = "android")
        || (cfg!(feature = "qa") && std::env::var_os("GRIETA_PHONE_RENDERER").is_some())
}

pub(crate) struct LaunchReportPlugin;
impl Plugin for LaunchReportPlugin {
    fn build(&self, app: &mut App) {
        stage("engine", "");
        app.insert_resource(RenderErrorHandler(|problem, main_world, _| {
            let line = format!("render {:?}: {}", problem.ty, problem.description);
            // One refused picture or effect must not end a match.
            if !matches!(problem.ty, ErrorType::OutOfMemory | ErrorType::DeviceLost) {
                ignored(&line);
                return RenderErrorPolicy::Ignore;
            }
            error(&line);
            main_world.write_message(AppExit::error());
            RenderErrorPolicy::StopRendering
        }))
        .add_systems(Startup, record_adapter)
        .add_systems(Update, record_menu);
    }
}

fn record_adapter(adapter: Option<Res<RenderAdapterInfo>>) {
    if let Some(adapter) = adapter {
        stage(
            "gpu",
            &format!(
                "{} / {} {} ({:?})",
                adapter.name, adapter.driver, adapter.driver_info, adapter.backend
            ),
        );
    }
}

fn record_menu(
    splash: Option<Res<crate::frontend::boot::BootSplash>>,
    time: Res<Time<Real>>,
    mut done: Local<bool>,
) {
    // The first frames prove nothing: the splash and the pipelines start in them.
    let settled = time.elapsed_secs() > 2.0;
    if *done || !settled || splash.is_some_and(|splash| splash.blocks_input()) {
        return;
    }
    *done = true;
    stage("menu", &format!("{:.1}s", time.elapsed_secs()));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn journal_lines_stay_on_one_bounded_line() {
        assert_eq!(
            one_line("panicked at\n  a.rs:1:\n boom"),
            "panicked at a.rs:1: boom"
        );
        assert_eq!(one_line(&"x".repeat(5000)).len(), 900);
    }
}
