//! Renders the arena and the champions without the game, then saves a frame.
//! OUT=shot.png VIEW=lane|close|wide|aram LEVEL=low|medium|high|ultra
use bevy::{
    camera::Hdr,
    core_pipeline::tonemapping::Tonemapping,
    gltf::GltfMaterialName,
    post_process::bloom::Bloom,
    prelude::*,
    render::view::screenshot::{Screenshot, save_to_disk},
};
use grieta_visuals::{
    ambience::{Ambience, VisualsCamera},
    batch::Tile,
    champion::ActorShading,
    decals::GroundDecal,
    environment::SkyLight,
    ribbon::RibbonTrail,
    scenery::*,
    shadows::ContactShadow,
    *,
};

const W: f32 = 0.8;
fn var(name: &str, or: &str) -> String {
    std::env::var(name).unwrap_or_else(|_| or.into())
}

fn main() {
    let level = match var("LEVEL", "medium").as_str() {
        "low" => GraphicsQuality::Low,
        "high" => GraphicsQuality::High,
        "ultra" => GraphicsQuality::Ultra,
        _ => GraphicsQuality::Medium,
    };
    App::new()
        .add_plugins(
            DefaultPlugins
                .set(AssetPlugin {
                    file_path: std::env::current_dir()
                        .unwrap()
                        .join("client/assets")
                        .display()
                        .to_string(),
                    ..default()
                })
                .set(WindowPlugin {
                    primary_window: Some(Window {
                        resolution: (1280, 720).into(),
                        ..default()
                    }),
                    ..default()
                }),
        )
        .insert_resource(level)
        .add_plugins(VisualsPlugin)
        .insert_resource(Ambience { active: true })
        .insert_resource(GlobalAmbientLight {
            color: Color::srgb(0.65, 0.80, 0.98),
            brightness: 260.0,
            ..default()
        })
        .add_systems(Startup, setup)
        .add_systems(Update, (tag_scenery, pose, fly, shoot))
        .run();
}

#[derive(Component)]
struct Planted;
#[derive(Component)]
struct Flying;

fn setup(
    mut commands: Commands,
    server: Res<AssetServer>,
    quality: Res<GraphicsQuality>,
    mut materials: ResMut<Assets<StandardMaterial>>,
    mut meshes: ResMut<Assets<Mesh>>,
) {
    let view = var("VIEW", "lane");
    let scale = Transform::from_scale(Vec3::new(W, 1.0, W));
    commands.spawn((
        WorldAssetRoot(server.load("verdant/environment.glb#Scene0")),
        scale,
    ));
    commands.spawn((
        WorldAssetRoot(server.load("verdant/foliage.glb#Scene0")),
        scale,
        Planted,
    ));
    let t = 0.6f32;
    let pitch = 55.0 - 38.0 * t * (1.0 - t);
    commands.spawn((
        DirectionalLight {
            color: Color::srgb(1.0, 0.935, 0.82),
            illuminance: 11_000.0,
            shadow_maps_enabled: quality.shadow_maps(),
            ..default()
        },
        Transform::from_rotation(Quat::from_euler(
            EulerRot::YXZ,
            -45f32.to_radians(),
            -pitch.to_radians(),
            0.0,
        )),
    ));
    let center = Vec3::new(-14.0, 0.0, -14.0);
    let (eye, target) = match view.as_str() {
        "close" => (center + Vec3::new(0.0, 2.6, 6.2), center + Vec3::Y * 1.15),
        "wide" => (center + Vec3::new(0.0, 52.0, 40.0), center),
        _ => (center + Vec3::new(0.0, 15.5, 11.5), center),
    };
    commands.spawn((
        Camera3d::default(),
        Msaa::Off,
        Hdr,
        Tonemapping::TonyMcMapface,
        VisualsCamera,
        SkyLight(620.0),
        Bloom {
            intensity: 0.12,
            ..Bloom::NATURAL
        },
        Transform::from_translation(eye).looking_at(target, Vec3::Y),
    ));
    for (i, slug) in ["warrior", "mage", "ranger", "healer", "warden"]
        .into_iter()
        .enumerate()
    {
        let ally = i < 3;
        let at = center
            + Vec3::new(
                i as f32 * 1.75 - 3.5,
                0.0,
                if view == "close" {
                    0.0
                } else {
                    (i % 2) as f32 * 2.0
                },
            );
        commands.spawn((
            WorldAssetRoot(server.load(format!("avatars/set01-{slug}.glb#Scene0"))),
            Transform::from_translation(at).with_rotation(Quat::from_rotation_y(
                std::f32::consts::PI + 0.35 + if i == 4 && view == "close" { 2.6 } else { 0.0 },
            )),
            ActorShading {
                outline: if ally {
                    Color::srgb(0.10, 0.62, 1.0)
                } else {
                    Color::srgb(1.0, 0.16, 0.10)
                },
                rim: if ally {
                    Color::srgb(0.55, 0.80, 1.0)
                } else {
                    Color::srgb(1.0, 0.55, 0.42)
                },
                hero: true,
            },
            ContactShadow {
                radius: 0.55,
                height: 1.8,
                foot: 0.0,
            },
        ));
    }
    commands.spawn((
        Flying,
        Mesh3d(meshes.add(Sphere::new(0.13))),
        MeshMaterial3d(materials.add(StandardMaterial {
            base_color: LinearRgba::rgb(6.0, 1.2, 0.8).into(),
            unlit: true,
            ..default()
        })),
        Transform::default(),
        RibbonTrail {
            color: LinearRgba::new(3.0, 0.5, 0.3, 1.0),
            ..default()
        },
    ));
}

fn tag_scenery(
    mut commands: Commands,
    new: Query<(Entity, &GltfMaterialName), Added<GltfMaterialName>>,
    parents: Query<&ChildOf>,
    planted: Query<(), With<Planted>>,
    actors: Query<(), With<ActorShading>>,
) {
    for (entity, name) in &new {
        if parents.iter_ancestors(entity).any(|e| actors.contains(e)) {
            continue;
        }
        let planted = parents.iter_ancestors(entity).any(|e| planted.contains(e));
        commands.entity(entity).insert(PaintScenery {
            arena: Arena::Verdant,
            surface: Surface::from_material(&name.0, planted),
        });
    }
}

/// Lower the arms out of the bind pose.
fn pose(mut bones: Query<(&Name, &mut Transform), Added<Name>>) {
    for (name, mut transform) in &mut bones {
        let side = match name.as_str() {
            "leftUpperArm" => 1.0,
            "rightUpperArm" => -1.0,
            _ => continue,
        };
        transform.rotation = Quat::from_rotation_z(side * 1.15);
    }
}

fn fly(time: Res<Time>, mut query: Query<&mut Transform, With<Flying>>) {
    for mut t in &mut query {
        let a = time.elapsed_secs() * 2.4;
        t.translation = Vec3::new(-14.0 + a.cos() * 4.5, 1.1, -11.5 + a.sin() * 2.0);
    }
}

fn shoot(
    mut commands: Commands,
    server: Res<AssetServer>,
    roots: Query<&WorldAssetRoot>,
    mut ready: Local<u32>,
    mut decals: MessageWriter<GroundDecal>,
    mut exit: MessageWriter<AppExit>,
    time: Res<Time>,
) {
    if !roots
        .iter()
        .all(|root| server.is_loaded_with_dependencies(root.0.id()))
    {
        return;
    }
    *ready += 1;
    if *ready == 60 {
        let at = Vec3::new(-14.0, 0.0, -10.6);
        decals.write(GroundDecal {
            at: at + Vec3::X * 3.4,
            radius: 1.5,
            life: 60.0,
            ..default()
        });
        decals.write(GroundDecal {
            tile: Tile::Cracks,
            at: at + Vec3::X * 3.4,
            radius: 1.7,
            life: 60.0,
            color: LinearRgba::new(4.0, 1.1, 0.3, 0.9),
            glow: true,
            ..default()
        });
        decals.write(GroundDecal {
            tile: Tile::Rune,
            at: at - Vec3::X * 3.6,
            radius: 1.6,
            life: 60.0,
            color: LinearRgba::new(0.4, 1.3, 2.4, 0.8),
            glow: true,
            ..default()
        });
    }
    let last = var("FRAMES", "110").parse::<u32>().unwrap();
    if *ready == last {
        info!("frame {:.0} ms", time.delta_secs() * 1000.0);
        commands
            .spawn(Screenshot::primary_window())
            .observe(save_to_disk(var("OUT", "shot.png")));
    }
    if *ready == last + 12 {
        exit.write(AppExit::Success);
    }
}
