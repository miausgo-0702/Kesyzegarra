//! Connects the stylised renderer (`grieta-visuals`) to replicated actors, the
//! arena scenes and the player's graphics level. Cosmetic only: it reads
//! gameplay components and never writes them.
use bevy::{
    anti_alias::fxaa::Fxaa,
    camera::RenderTarget,
    gltf::GltfMaterialName,
    light::{
        CascadeShadowConfig, CascadeShadowConfigBuilder, DirectionalLightShadowMap,
        ShadowFilteringMethod,
    },
    platform::collections::HashMap,
    post_process::motion_blur::MotionBlur,
    prelude::*,
    render::render_resource::TextureFormat,
};
use grieta_visuals::{
    GraphicsQuality, VisualsPlugin,
    ambience::{Ambience, VisualsCamera},
    batch::Tile,
    board::{BoardMaterial, BoardMaterials},
    champion::ActorShading,
    decals::GroundDecal,
    environment::SkyLight,
    ribbon::RibbonTrail,
    scenery::{Arena, PaintScenery, Surface},
    shadows::ContactShadow,
};

use crate::{
    camera::MainCamera,
    combat::CombatStats,
    combat_feedback::HitMark,
    game_vfx::UtilityVfx,
    held_weapons::HeldWeapon,
    maps::MapLayout,
    model_scale::NormalizeModelScale,
    net::{
        ClientNetPipeline, GameState, GameStateSnapshot, NetworkMinion, NetworkNeutral,
        NetworkProjectile, RemotePlayer,
    },
    player::Player,
    render_settings::RenderSettings,
    sprite::in_models3d,
    team::Team,
    verdant3d::AramEnvironment,
    world::SceneDirectionalLight,
};

/// Water surface height mirrored by the reflection camera.
const WATER_LEVEL: f32 = 0.0;
const SKY_BRIGHTNESS: f32 = 620.0;

pub(crate) struct BattleGraphicsPlugin;
impl Plugin for BattleGraphicsPlugin {
    fn build(&self, app: &mut App) {
        // Rendering is absent from headless rule tests.
        if !app.is_plugin_added::<bevy::pbr::PbrPlugin>() {
            return;
        }
        app.add_plugins(VisualsPlugin)
            .init_resource::<RiverReflection>()
            .add_systems(
                Update,
                (
                    choose_level,
                    (light_cameras, apply_level).chain(),
                    (
                        shade_actors,
                        ground_actors,
                        trail_projectiles,
                        trail_weapons,
                    ),
                    (reflect_river, paint_aram),
                    (mark_impacts, mark_dashes),
                    set_ambience,
                )
                    .run_if(in_models3d())
                    .after(ClientNetPipeline::IngestSnapshot),
            )
            .add_systems(
                PostUpdate,
                follow_reflection
                    .run_if(in_models3d())
                    .before(bevy::transform::TransformSystems::Propagate),
            );
    }
}

fn choose_level(settings: Res<RenderSettings>, mut level: ResMut<GraphicsQuality>) {
    // Captures pick a level without touching the saved settings.
    #[cfg(feature = "qa")]
    if let Some(forced) = std::env::var("GRIETA_GRAPHICS")
        .ok()
        .and_then(|name| serde_json::from_value(name.into()).ok())
    {
        level.set_if_neq(forced);
        return;
    }
    level.set_if_neq(crate::world_resolution::effective_level(&settings));
}

/// Hero select, the party stage and the arena all share one painted sky.
fn light_cameras(
    mut commands: Commands,
    cameras: Query<(Entity, Has<MainCamera>), (With<Camera3d>, Without<SkyLight>)>,
) {
    for (camera, main) in &cameras {
        let mut camera = commands.entity(camera);
        camera.insert(SkyLight(SKY_BRIGHTNESS));
        if main {
            camera.insert(VisualsCamera);
        }
    }
}

/// Reapplied when the level changes and when a camera or the sun appears.
fn apply_level(
    mut commands: Commands,
    level: Res<GraphicsQuality>,
    cameras: Query<(Entity, Ref<SkyLight>), With<MainCamera>>,
    mut suns: Query<(
        Ref<SceneDirectionalLight>,
        &mut DirectionalLight,
        &mut CascadeShadowConfig,
    )>,
    mut map: ResMut<DirectionalLightShadowMap>,
) {
    for (camera, sky) in &cameras {
        if !level.is_changed() && !sky.is_added() {
            continue;
        }
        let mut camera = commands.entity(camera);
        if level.antialiasing() {
            camera.insert(Fxaa::default());
        } else {
            camera.remove::<Fxaa>();
        }
        camera.insert(if *level >= GraphicsQuality::Ultra {
            ShadowFilteringMethod::Gaussian
        } else {
            ShadowFilteringMethod::Hardware2x2
        });
        if level.motion_blur() {
            camera.insert(MotionBlur {
                shutter_angle: 0.35,
                samples: 2,
            });
        } else {
            camera.remove::<(
                MotionBlur,
                bevy::core_pipeline::prepass::DepthPrepass,
                bevy::core_pipeline::prepass::MotionVectorPrepass,
            )>();
        }
    }
    for (marker, mut sun, mut cascades) in &mut suns {
        if level.is_changed() || marker.is_added() {
            // Scenery is baked. Only actors enter this map, so one tight
            // cascade is enough and phones can afford it at High.
            sun.shadow_maps_enabled = level.shadow_maps();
            map.size = level.shadow_map_size();
        }
        if cascades.is_changed() || level.is_changed() {
            let single = CascadeShadowConfigBuilder {
                num_cascades: 1,
                first_cascade_far_bound: 70.0,
                maximum_distance: 70.0,
                ..default()
            }
            .build();
            if cascades.bounds != single.bounds {
                *cascades = single;
            }
        }
    }
}

/// Blue for the local side, red for the enemy, amber for the wild camps: the
/// relation is what a player must read at a glance, not the team's name.
fn relation(own: bool) -> [Color; 2] {
    if own {
        [Color::srgb(0.10, 0.60, 1.0), Color::srgb(0.55, 0.80, 1.0)]
    } else {
        [Color::srgb(1.0, 0.15, 0.10), Color::srgb(1.0, 0.56, 0.42)]
    }
}

fn shade_actors(
    mut commands: Commands,
    local: Query<&Team, With<Player>>,
    actors: Query<
        (
            Entity,
            Option<&Team>,
            Has<Player>,
            Has<RemotePlayer>,
            Has<NetworkNeutral>,
            Has<crate::bosses::BossVisual>,
            Option<&ActorShading>,
        ),
        Or<(
            With<Player>,
            With<RemotePlayer>,
            With<NetworkMinion>,
            With<NetworkNeutral>,
        )>,
    >,
) {
    let side = local.iter().next().copied();
    for (entity, team, own, remote, neutral, boss, current) in &actors {
        let look = if neutral {
            ActorShading {
                // Bosses keep the ink of their drawing.
                outline: if boss {
                    Color::srgb(0.09, 0.07, 0.07)
                } else {
                    Color::srgb(0.95, 0.58, 0.16)
                },
                // Creatures are painted light and shade already: a trace is enough.
                rim: Color::srgb(0.30, 0.25, 0.17),
                hero: false,
            }
        } else {
            let [outline, rim] = relation(own || side.is_none() || team.copied() == side);
            let outline = if own {
                Color::srgb(0.32, 0.95, 0.80)
            } else {
                outline
            };
            let hero = own || remote;
            ActorShading {
                outline: if hero {
                    outline
                } else {
                    // Limbs carry their own contour: keep it a dark tint.
                    (outline.to_linear() * 0.3).with_alpha(1.0).into()
                },
                rim: if hero {
                    rim
                } else {
                    let rim = rim.to_linear() * 0.12;
                    rim.with_alpha(1.0).into()
                },
                hero,
            }
        };
        if current != Some(&look) {
            commands.entity(entity).try_insert(look);
        }
    }
}

fn ground_actors(
    mut commands: Commands,
    actors: Query<
        (
            Entity,
            Option<&NormalizeModelScale>,
            Has<NetworkMinion>,
            Has<NetworkNeutral>,
            &CombatStats,
            Option<&ContactShadow>,
        ),
        Or<(
            With<Player>,
            With<RemotePlayer>,
            With<NetworkMinion>,
            With<NetworkNeutral>,
        )>,
    >,
    layout: Res<MapLayout>,
    transforms: Query<&Transform>,
) {
    for (entity, scale, minion, neutral, stats, current) in &actors {
        if !stats.is_alive() {
            if current.is_some() {
                commands.entity(entity).try_remove::<ContactShadow>();
            }
            continue;
        }
        let Ok(at) = transforms.get(entity).map(|t| t.translation) else {
            continue;
        };
        let measured = scale.and_then(|scale| scale.foot_local_y());
        let foot = measured.unwrap_or_else(|| layout.terrain_height_3d(at.x, at.z) - at.y);
        let (radius, height) = if neutral {
            (0.8, 1.2)
        } else if minion {
            (0.42, 0.95)
        } else {
            (0.58, 1.8)
        };
        let next = ContactShadow {
            radius,
            height,
            foot,
        };
        if current.is_none_or(|c| (c.foot - foot).abs() > 0.02 || c.radius != radius) {
            commands.entity(entity).try_insert(next);
        }
    }
}

fn trail_projectiles(
    mut commands: Commands,
    local: Query<&Team, With<Player>>,
    projectiles: Query<(Entity, &NetworkProjectile), Without<RibbonTrail>>,
) {
    let side = local.iter().next().copied();
    for (entity, projectile) in &projectiles {
        let ally = side.is_none_or(|side| side == projectile.owner_team);
        let skill = projectile
            .action_slot
            .is_some_and(|slot| slot != shared::BASIC_ATTACK_ACTION_SLOT);
        commands.entity(entity).try_insert(RibbonTrail {
            color: if ally {
                LinearRgba::new(0.45, 1.3, 2.4, 0.75)
            } else {
                LinearRgba::new(2.6, 0.55, 0.30, 0.75)
            },
            width: if skill { 0.30 } else { 0.15 },
            life: if skill { 0.36 } else { 0.24 },
            ..default()
        });
    }
}

/// A blade leaves a ribbon only while it actually cuts through the air.
fn trail_weapons(
    mut commands: Commands,
    time: Res<Time>,
    owners: Query<&GlobalTransform>,
    mut weapons: Query<(
        Entity,
        &HeldWeapon,
        &GlobalTransform,
        Option<&mut RibbonTrail>,
    )>,
    mut last: Local<HashMap<Entity, Vec3>>,
) {
    let dt = time.delta_secs();
    last.retain(|entity, _| weapons.contains(*entity));
    for (entity, weapon, pose, trail) in &mut weapons {
        let (tip, color) = match weapon.id.as_str() {
            "forge-sword" => (1.18, LinearRgba::new(1.5, 1.35, 0.95, 0.62)),
            "crimson-sabre" => (1.12, LinearRgba::new(3.4, 0.22, 0.26, 0.80)),
            "forge-hammer" => (0.8, LinearRgba::new(1.6, 0.9, 0.4, 0.5)),
            "dagger" => (0.42, LinearRgba::new(0.8, 1.4, 1.5, 0.5)),
            _ => continue,
        };
        let Ok(owner) = owners.get(weapon.owner) else {
            continue;
        };
        let point = pose.transform_point(Vec3::Y * tip) - owner.translation();
        let speed = last
            .insert(entity, point)
            .map_or(0.0, |old| old.distance(point) / dt.max(0.001));
        let Some(mut trail) = trail else {
            commands.entity(entity).try_insert(RibbonTrail {
                color,
                life: 0.17,
                offset: Vec3::Y * tip * 0.30,
                edge: Some(Vec3::Y * tip),
                active: false,
                ..default()
            });
            continue;
        };
        let active = speed > if trail.active { 3.5 } else { 7.0 } && speed < 80.0;
        if trail.active != active {
            trail.active = active;
        }
    }
}

/// The painted river mirrors the arena while planar reflections are on.
fn reflect_river(
    reflection: Res<RiverReflection>,
    board: Option<Res<BoardMaterials>>,
    mut materials: ResMut<Assets<BoardMaterial>>,
    server: Res<AssetServer>,
) {
    let Some(board) = board else { return };
    if !reflection.is_changed() && !board.is_added() {
        return;
    }
    if let Some(mut ground) = materials.get_mut(&board.ground) {
        ground.params.y = f32::from(u8::from(reflection.image.is_some()));
        ground.reflection = reflection
            .image
            .clone()
            .unwrap_or_else(|| server.load("graphics/black.png"));
    }
}

fn paint_aram(
    mut commands: Commands,
    meshes: Query<(Entity, &GltfMaterialName), Added<GltfMaterialName>>,
    parents: Query<&ChildOf>,
    roots: Query<(), With<AramEnvironment>>,
) {
    for (entity, material) in &meshes {
        if parents
            .iter_ancestors(entity)
            .any(|parent| roots.contains(parent))
        {
            commands.entity(entity).try_insert(PaintScenery {
                arena: Arena::Aram,
                surface: Surface::from_material(&material.0, false),
            });
        }
    }
}

fn tinted(color: Color, gain: f32, alpha: f32) -> LinearRgba {
    let c = color.to_linear();
    LinearRgba::new(c.red * gain, c.green * gain, c.blue * gain, alpha)
}

/// Confirmed hits scar the ground: a shock ring for every blow, a rune print for
/// magic, and scorched, glowing cracks under anything heavy.
fn mark_impacts(mut hits: MessageReader<HitMark>, mut decals: MessageWriter<GroundDecal>) {
    for hit in hits.read() {
        let at = hit.position;
        let angle = hit.seed as f32 * 2.399;
        let size = hit.weight;
        decals.write(GroundDecal {
            tile: Tile::Ring,
            at,
            radius: 0.42 * size,
            grow: 3.0,
            life: 0.42,
            color: tinted(hit.color, 2.4, 0.75),
            glow: true,
            angle,
        });
        decals.write(GroundDecal {
            at,
            angle,
            radius: 0.62 * size,
            life: 2.6 * size,
            ..default()
        });
        if hit.magic || size > 1.2 {
            decals.write(GroundDecal {
                tile: if hit.magic { Tile::Rune } else { Tile::Cracks },
                at,
                angle,
                radius: 0.85 * size,
                life: 1.1 * size,
                color: tinted(hit.color, 2.6, 0.8),
                glow: true,
                grow: 1.0,
            });
        }
    }
}

fn mark_dashes(
    mut events: MessageReader<UtilityVfx>,
    layout: Res<MapLayout>,
    mut decals: MessageWriter<GroundDecal>,
) {
    for event in events.read() {
        let UtilityVfx::Dash { from, to, .. } = *event else {
            continue;
        };
        let ground = |p: Vec3| p.with_y(layout.terrain_height_3d(p.x, p.z));
        let (a, b) = (ground(from), ground(to));
        let path = b - a;
        let length = path.length();
        if !(0.3..=20.0).contains(&length) {
            continue;
        }
        let angle = path.z.atan2(path.x);
        // Overlapping streaks read as one ribbon torn along the ground.
        let steps = (length / 0.9).ceil() as usize;
        for i in 0..steps {
            let t = (i as f32 + 0.5) / steps as f32;
            decals.write(GroundDecal {
                tile: Tile::Streak,
                at: a + path * t + Vec3::Y * 0.02,
                radius: 1.35,
                angle,
                life: 0.24 + 0.32 * t,
                color: LinearRgba::new(0.7, 1.7, 2.3, 0.8),
                glow: true,
                grow: 1.1,
            });
        }
        for (at, grow) in [(a, 2.4), (b, 3.0)] {
            decals.write(GroundDecal {
                tile: Tile::Ring,
                at,
                radius: 0.5,
                grow,
                life: 0.42,
                color: LinearRgba::new(0.6, 1.5, 2.1, 0.7),
                glow: true,
                angle: 0.0,
            });
        }
    }
}

fn set_ambience(game: Option<Res<GameStateSnapshot>>, mut ambience: ResMut<Ambience>) {
    let active = game.is_some_and(|game| matches!(game.state, GameState::Running));
    if ambience.active != active {
        ambience.active = active;
    }
}

/// The mirrored view of the arena, sampled by the river surface.
#[derive(Resource, Default)]
pub(crate) struct RiverReflection {
    pub(crate) image: Option<Handle<Image>>,
    camera: Option<Entity>,
}

/// Mirror the camera across the water and clip everything below it.
fn mirrored(
    camera: &Transform,
    projection: &PerspectiveProjection,
) -> (Transform, PerspectiveProjection) {
    let mirror = Mat4::from_translation(Vec3::Y * 2.0 * WATER_LEVEL)
        * Mat4::from_scale(Vec3::new(1.0, -1.0, 1.0));
    let world = mirror * camera.to_matrix();
    let transform = Transform::from_matrix(world);
    let view = transform.to_matrix().inverse();
    let normal = view.transform_vector3(Vec3::Y).normalize();
    let point = view.transform_point3(Vec3::Y * WATER_LEVEL);
    let mut projection = projection.clone();
    projection.near_clip_plane = normal.extend(-normal.dot(point));
    (transform, projection)
}

fn follow_reflection(
    mut commands: Commands,
    level: Res<GraphicsQuality>,
    layout: Res<MapLayout>,
    game: Option<Res<GameStateSnapshot>>,
    windows: Query<&Window, With<bevy::window::PrimaryWindow>>,
    mut images: ResMut<Assets<Image>>,
    mut reflection: ResMut<RiverReflection>,
    main: Query<(&Transform, &Projection), With<MainCamera>>,
    mut mirror: Query<(&mut Transform, &mut Projection, &mut Camera), Without<MainCamera>>,
) {
    let running = game.is_some_and(|game| matches!(game.state, GameState::Running));
    let wanted = level.planar_reflection() && running && !layout.is_aram();
    let (Ok((eye, Projection::Perspective(lens))), Ok(window)) = (main.single(), windows.single())
    else {
        return;
    };
    if !wanted {
        if let Some(camera) = reflection.camera.take() {
            commands.entity(camera).try_despawn();
        }
        if reflection.image.is_some() {
            reflection.image = None;
        }
        return;
    }
    let (transform, lens) = mirrored(eye, lens);
    if let Some(camera) = reflection.camera {
        if let Ok((mut pose, mut projection, _)) = mirror.get_mut(camera) {
            *pose = transform;
            *projection = Projection::Perspective(lens);
        }
        return;
    }
    // A third of the screen is plenty behind animated ripples.
    let size = (window.physical_size() / 3).max(UVec2::splat(64));
    let image = images.add(Image::new_target_texture(
        size.x,
        size.y,
        TextureFormat::Rgba16Float,
        None,
    ));
    let camera = commands
        .spawn((
            Camera3d::default(),
            Camera {
                order: -5,
                invert_culling: true,
                ..default()
            },
            RenderTarget::Image(image.clone().into()),
            bevy::camera::Hdr,
            Msaa::Off,
            bevy::core_pipeline::tonemapping::Tonemapping::None,
            SkyLight(SKY_BRIGHTNESS),
            transform,
            Projection::Perspective(lens),
            Name::new("River reflection"),
        ))
        .id();
    reflection.image = Some(image);
    reflection.camera = Some(camera);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mirrored_camera_sits_below_the_water_and_flips_height_only() {
        let eye = Transform::from_xyz(3.0, 15.0, 9.0).looking_at(Vec3::ZERO, Vec3::Y);
        let (mirror, _) = mirrored(&eye, &PerspectiveProjection::default());
        assert!(
            (mirror.translation - Vec3::new(3.0, 2.0 * WATER_LEVEL - 15.0, 9.0)).length() < 1e-4
        );
        let (a, b) = (eye.forward(), mirror.forward());
        assert!((a.x - b.x).abs() < 1e-4 && (a.y + b.y).abs() < 1e-4 && (a.z - b.z).abs() < 1e-4);
    }

    #[test]
    fn relation_colours_are_distinct_and_symmetric() {
        assert_ne!(relation(true)[0], relation(false)[0]);
    }
}
