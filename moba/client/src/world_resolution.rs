//! Draws the 3D battlefield at a resolution the phone can keep fluid, under a
//! user interface that stays at full resolution.
//!
//! The main camera renders into an image; a second camera shows it behind the
//! interface. The image keeps the window's logical size (its scale factor is
//! lowered with its pixels), so projections to and from the screen are
//! unchanged. Menus cover the battlefield, so it is not drawn behind them. When
//! the measured rate stays low during a match the picture steps down by itself,
//! until the player chooses a graphics level.
use bevy::{
    camera::{ImageRenderTarget, RenderTarget},
    prelude::*,
    render::render_resource::TextureFormat,
    ui::IsDefaultUiCamera,
    window::PrimaryWindow,
};
use grieta_visuals::GraphicsQuality;

use crate::{
    camera::MainCamera,
    frontend::AppScreen,
    render_settings::{MeasuredFps, RenderSettings},
};

/// Below this share of the chosen rate for [`PATIENCE`] seconds, step down.
const FLUID_SHARE: f64 = 0.82;
const PATIENCE: f32 = 4.0;
/// Loading spikes and shader compilation at the start of a match do not count.
const WARM_UP: f32 = 8.0;
/// Rows of the battlefield picture at each automatic step.
const ROWS: [u32; 4] = [864, 720, 600, 480];
/// From this step the automatic level is Low.
const LOW_FROM: u8 = 2;
pub(crate) const LAST_STEP: u8 = ROWS.len() as u8 - 1;

pub(crate) struct WorldResolutionPlugin;

#[derive(Resource)]
struct WorldPicture {
    image: Handle<Image>,
    node: Entity,
}

impl Plugin for WorldResolutionPlugin {
    fn build(&self, app: &mut App) {
        let phone = app
            .world()
            .get_resource::<crate::ui::UiPlatform>()
            .is_some_and(|platform| platform.is_mobile());
        if !phone || !app.is_plugin_added::<bevy::pbr::PbrPlugin>() {
            return;
        }
        app.add_systems(PostStartup, split)
            .add_systems(Update, (keep_fluid, rest_behind_menus))
            .add_systems(PostUpdate, resize.before(bevy::camera::CameraUpdateSystems));
    }
}

/// The level that is drawn: the player's choice, or the automatic one.
pub(crate) fn effective_level(settings: &RenderSettings) -> GraphicsQuality {
    if crate::launch_report::safe_mode() || (settings.auto && settings.auto_step >= LOW_FROM) {
        GraphicsQuality::Low
    } else {
        settings.graphics
    }
}

/// Rows drawn for the battlefield on a screen of `rows`.
fn picture_rows(settings: &RenderSettings, rows: u32) -> u32 {
    let wanted = if crate::launch_report::safe_mode() {
        ROWS[LAST_STEP as usize]
    } else if settings.auto {
        ROWS[usize::from(settings.auto_step.min(LAST_STEP))]
    } else {
        match settings.graphics {
            GraphicsQuality::Low => 600,
            GraphicsQuality::Medium => 864,
            GraphicsQuality::High => 1080,
            GraphicsQuality::Ultra => rows,
        }
    };
    wanted.min(rows).max(1)
}

fn picture_size(settings: &RenderSettings, window: UVec2) -> UVec2 {
    let rows = picture_rows(settings, window.y);
    let columns = (f64::from(window.x) * f64::from(rows) / f64::from(window.y.max(1))).round();
    UVec2::new((columns as u32).max(1), rows)
}

fn split(
    mut commands: Commands,
    mut images: ResMut<Assets<Image>>,
    settings: Res<RenderSettings>,
    window: Single<&Window, With<PrimaryWindow>>,
    camera: Single<Entity, (With<MainCamera>, With<Camera3d>)>,
) {
    let size = picture_size(&settings, window.physical_size());
    let image = images.add(Image::new_target_texture(
        size.x,
        size.y,
        TextureFormat::Rgba8UnormSrgb,
        None,
    ));
    commands
        .entity(*camera)
        .insert(target(image.clone(), size, &window));
    let screen = commands
        .spawn((
            Camera2d,
            Camera {
                order: 10,
                clear_color: ClearColorConfig::Custom(Color::BLACK),
                ..default()
            },
            Msaa::Off,
            IsDefaultUiCamera,
            Name::new("ScreenCamera"),
        ))
        .id();
    let node = commands
        .spawn((
            Node {
                position_type: PositionType::Absolute,
                width: Val::Percent(100.0),
                height: Val::Percent(100.0),
                ..default()
            },
            ImageNode::new(image.clone()),
            GlobalZIndex(i32::MIN),
            UiTargetCamera(screen),
            Pickable::IGNORE,
            Name::new("BattlefieldPicture"),
        ))
        .id();
    commands.insert_resource(WorldPicture { image, node });
}

fn target(handle: Handle<Image>, size: UVec2, window: &Window) -> RenderTarget {
    let share = size.y as f32 / window.physical_height().max(1) as f32;
    RenderTarget::Image(ImageRenderTarget {
        handle,
        scale_factor: window.scale_factor() * share,
    })
}

fn resize(
    picture: Option<Res<WorldPicture>>,
    settings: Res<RenderSettings>,
    window: Single<Ref<Window>, With<PrimaryWindow>>,
    mut images: ResMut<Assets<Image>>,
    mut camera: Single<&mut RenderTarget, With<MainCamera>>,
) {
    let Some(picture) = picture else { return };
    if (!settings.is_changed() && !window.is_changed()) || window.physical_size().min_element() == 0
    {
        return;
    }
    let size = picture_size(&settings, window.physical_size());
    if images
        .get(&picture.image)
        .is_some_and(|image| image.size() != size)
        && let Some(mut image) = images.get_mut(&picture.image)
    {
        image.resize(bevy::render::render_resource::Extent3d {
            width: size.x,
            height: size.y,
            depth_or_array_layers: 1,
        });
    }
    let next = target(picture.image.clone(), size, &window);
    let same =
        matches!((&**camera, &next), (RenderTarget::Image(a), RenderTarget::Image(b)) if a == b);
    if !same {
        **camera = next;
    }
}

/// Loading keeps drawing: it prepares the battlefield's materials.
fn draws_world(screen: AppScreen) -> bool {
    !screen.is_menu() || screen == AppScreen::Loading
}

fn rest_behind_menus(
    screen: Option<Res<State<AppScreen>>>,
    picture: Option<Res<WorldPicture>>,
    mut camera: Single<&mut Camera, (With<MainCamera>, With<Camera3d>)>,
    mut nodes: Query<&mut Node>,
) {
    let (Some(screen), Some(picture)) = (screen, picture) else {
        return;
    };
    let draws = draws_world(*screen.get());
    if camera.is_active != draws {
        camera.is_active = draws;
    }
    let display = if draws { Display::Flex } else { Display::None };
    if let Ok(mut node) = nodes.get_mut(picture.node)
        && node.display != display
    {
        node.display = display;
    }
}

/// Seconds of a match that were too slow, in a row.
#[derive(Default)]
struct Slow {
    played: f32,
    slow: f32,
}

impl Slow {
    /// Whether the picture should step down now.
    fn observe(&mut self, delta: f32, fps: Option<f64>, limit: u16) -> bool {
        self.played += delta;
        let Some(fps) = fps else { return false };
        if self.played < WARM_UP || fps >= f64::from(limit) * FLUID_SHARE {
            self.slow = 0.0;
            return false;
        }
        self.slow += delta;
        if self.slow < PATIENCE {
            return false;
        }
        // The new size gets its own warm-up before it is judged.
        *self = Self {
            played: WARM_UP * 0.5,
            slow: 0.0,
        };
        true
    }
}

fn keep_fluid(
    time: Res<Time<Real>>,
    screen: Option<Res<State<AppScreen>>>,
    measured: Res<MeasuredFps>,
    mut settings: ResMut<RenderSettings>,
    mut slow: Local<Slow>,
) {
    if !settings.auto || screen.is_none_or(|screen| *screen.get() != AppScreen::InMatch) {
        *slow = Slow::default();
        return;
    }
    // Every phone can aim for 60; a 120 Hz choice is not a reason to lower the picture.
    if slow.observe(
        time.delta_secs(),
        measured.value(),
        settings.fps_limit.min(60),
    ) && settings.auto_step < LAST_STEP
    {
        settings.auto_step += 1;
        info!("Battlefield picture lowered to step {}", settings.auto_step);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_picture_keeps_the_screen_shape_and_never_exceeds_it() {
        let auto = RenderSettings::default();
        assert_eq!(
            picture_size(&auto, UVec2::new(2400, 1080)),
            UVec2::new(1920, 864)
        );
        assert_eq!(
            picture_size(&auto, UVec2::new(1600, 720)),
            UVec2::new(1600, 720)
        );
        let slow = RenderSettings {
            auto_step: LAST_STEP,
            ..auto
        };
        assert_eq!(picture_size(&slow, UVec2::new(2400, 1080)).y, 480);
        assert_eq!(effective_level(&slow), GraphicsQuality::Low);
        let chosen = RenderSettings {
            auto: false,
            graphics: GraphicsQuality::Ultra,
            ..slow
        };
        assert_eq!(picture_size(&chosen, UVec2::new(2400, 1080)).y, 1080);
        assert_eq!(effective_level(&chosen), GraphicsQuality::Ultra);
    }

    #[test]
    fn only_a_lasting_low_rate_after_the_warm_up_steps_down() {
        let mut slow = Slow::default();
        for _ in 0..7 {
            assert!(!slow.observe(1.0, Some(20.0), 60));
        }
        assert!(!slow.observe(1.0, Some(20.0), 60));
        assert!(!slow.observe(1.0, Some(58.0), 60));
        for _ in 0..3 {
            assert!(!slow.observe(1.0, Some(30.0), 60));
        }
        assert!(slow.observe(1.0, Some(30.0), 60));
        assert!(!slow.observe(1.0, Some(30.0), 60));
    }
}
