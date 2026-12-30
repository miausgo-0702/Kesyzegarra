//! Jungle camps: stone and crystal creatures. Shared geometry and materials
//! survive waves/respawns; articulated parts belong to each actor root.

use bevy::prelude::*;

use crate::model_scale::NormalizeModelScale;
use crate::net::{NetworkMinionAction, NeutralAiState, NeutralAiStateTag, NeutralCampType};
use crate::sprite::PlayerVisualMode;

#[derive(Resource)]
pub(crate) struct CreatureAssets {
    block: Handle<Mesh>,
    stone: Handle<Mesh>,
    crystal: Handle<Mesh>,
    ivory: Handle<StandardMaterial>,
    brass: Handle<StandardMaterial>,
    jade: Handle<StandardMaterial>,
    azure: Handle<StandardMaterial>,
    aether: Handle<StandardMaterial>,
}

#[derive(Component, Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum ProceduralCreature {
    Jungle(NeutralCampType),
}

#[derive(Component)]
pub(crate) struct CreaturePart {
    owner: Entity,
    rest: Transform,
    motion: PartMotion,
}

#[derive(Clone, Copy)]
enum PartMotion {
    Still,
    Leg(f32),
    Arm(f32),
}

/// A replicated release starts one bounded pose; an unchanged attack state
/// never fabricates another strike. Initial snapshots establish a baseline.
#[derive(Component)]
pub(crate) struct MinionAttackPulse {
    sequence: u64,
    remaining: f32,
}

impl MinionAttackPulse {
    pub(crate) fn at_sequence(sequence: u64) -> Self {
        Self {
            sequence,
            remaining: 0.0,
        }
    }
}

impl MinionAttackPulse {
    /// 1 at the release, back to 0 when the pose has recovered.
    pub(crate) fn strength(&self) -> f32 {
        (self.remaining.max(0.0) / MINION_ATTACK_POSE_SECONDS).sqrt()
    }
}

const MINION_ATTACK_POSE_SECONDS: f32 = 0.36;

pub(crate) fn update_minion_attack_pulses(
    time: Res<Time>,
    mut minions: Query<(&NetworkMinionAction, &mut MinionAttackPulse)>,
) {
    for (action, mut pulse) in &mut minions {
        pulse.remaining = (pulse.remaining - time.delta_secs()).max(0.0);
        if action.0 > pulse.sequence {
            pulse.sequence = action.0;
            pulse.remaining = MINION_ATTACK_POSE_SECONDS;
        }
    }
}

/// A 2D startup allocates no procedural 3D resources or model loads.
pub(crate) fn setup_creature_assets(
    mut commands: Commands,
    mode: Res<PlayerVisualMode>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
) {
    if *mode != PlayerVisualMode::Models3d {
        return;
    }
    let mut stone = Sphere::new(0.5)
        .mesh()
        .ico(1)
        .expect("fixed one-subdivision icosphere is valid");
    stone.duplicate_vertices();
    stone.compute_flat_normals();
    let mut material = |base_color, emissive, metallic| {
        materials.add(StandardMaterial {
            base_color,
            emissive,
            metallic,
            perceptual_roughness: if metallic > 0.0 { 0.43 } else { 0.82 },
            ..default()
        })
    };
    commands.insert_resource(CreatureAssets {
        block: meshes.add(Cuboid::new(1.0, 1.0, 1.0)),
        stone: meshes.add(stone),
        crystal: meshes.add(Cone::new(0.5, 1.0).mesh().resolution(4)),
        ivory: material(Color::srgb(0.67, 0.72, 0.58), LinearRgba::BLACK, 0.0),
        brass: material(Color::srgb(0.58, 0.39, 0.13), LinearRgba::BLACK, 0.7),
        jade: material(
            Color::srgb(0.18, 0.65, 0.35),
            LinearRgba::new(0.04, 0.22, 0.07, 1.0),
            0.1,
        ),
        azure: material(
            Color::srgb(0.16, 0.46, 0.9),
            LinearRgba::new(0.03, 0.10, 0.32, 1.0),
            0.1,
        ),
        aether: material(
            Color::srgb(0.64, 0.36, 0.83),
            LinearRgba::new(0.15, 0.05, 0.22, 1.0),
            0.1,
        ),
    });
}

/// Original forest silhouettes: a crested runner, broad stone bruiser and
/// low four-legged spitter. All geometry shares the lane creature asset cache.
pub(crate) fn spawn_creature(
    commands: &mut Commands,
    owner: Entity,
    camp_type: NeutralCampType,
    assets: &CreatureAssets,
) {
    let (accent, body_width, body_height, body_length, body_y) = match camp_type {
        NeutralCampType::Skirmisher => (&assets.jade, 0.68, 0.85, 0.65, 1.0),
        NeutralCampType::Bruiser => (&assets.brass, 1.65, 1.35, 1.0, 1.0),
        _ => (&assets.aether, 1.1, 0.65, 1.55, 0.6),
    };
    commands
        .entity(owner)
        .insert(ProceduralCreature::Jungle(camp_type))
        .with_children(|parent| {
            let mut part = |name: &str,
                            mesh: &Handle<Mesh>,
                            material: &Handle<StandardMaterial>,
                            translation: Vec3,
                            scale: Vec3,
                            roll: f32,
                            motion: PartMotion| {
                let rest = Transform::from_translation(translation)
                    .with_scale(scale)
                    .with_rotation(Quat::from_rotation_z(roll));
                parent.spawn((
                    Mesh3d(mesh.clone()),
                    MeshMaterial3d(material.clone()),
                    rest,
                    Visibility::default(),
                    CreaturePart {
                        owner,
                        rest,
                        motion,
                    },
                    Name::new(format!("JungleCreature-{name}")),
                ));
            };
            part(
                "body",
                &assets.stone,
                &assets.ivory,
                Vec3::new(0.0, body_y, 0.0),
                Vec3::new(body_width, body_height, body_length),
                0.0,
                PartMotion::Still,
            );
            let spitter = camp_type == NeutralCampType::Spitter;
            let bruiser = camp_type == NeutralCampType::Bruiser;
            let head_y = if spitter { 0.72 } else { 1.55 };
            let head_z = if spitter { 0.85 } else { 0.23 };
            part(
                "head",
                &assets.stone,
                accent,
                Vec3::new(0.0, head_y, head_z),
                Vec3::new(0.68, 0.56, 0.65),
                0.0,
                PartMotion::Still,
            );
            for side in [-1.0, 1.0] {
                part(
                    "eye",
                    &assets.block,
                    &assets.azure,
                    Vec3::new(side * 0.18, head_y + 0.08, head_z + 0.30),
                    Vec3::new(0.14, 0.12, 0.08),
                    0.0,
                    PartMotion::Still,
                );
                let leg_x = if bruiser {
                    0.46
                } else if spitter {
                    0.54
                } else {
                    0.28
                };
                let leg_height = if spitter { 0.42 } else { 0.65 };
                for z in if spitter {
                    vec![-0.50, 0.50]
                } else {
                    vec![0.0]
                } {
                    part(
                        "leg",
                        &assets.block,
                        &assets.ivory,
                        Vec3::new(side * leg_x, leg_height * 0.5, z),
                        Vec3::new(if bruiser { 0.42 } else { 0.23 }, leg_height, 0.32),
                        0.0,
                        PartMotion::Leg(if z < 0.0 { -side } else { side }),
                    );
                }
                if !spitter {
                    part(
                        if bruiser { "boulder-fist" } else { "blade-arm" },
                        if bruiser {
                            &assets.stone
                        } else {
                            &assets.crystal
                        },
                        accent,
                        Vec3::new(side * if bruiser { 1.0 } else { 0.52 }, 0.9, 0.18),
                        if bruiser {
                            Vec3::new(0.65, 0.92, 0.70)
                        } else {
                            Vec3::new(0.23, 1.0, 0.34)
                        },
                        -side * 0.18,
                        PartMotion::Arm(side),
                    );
                }
                if camp_type == NeutralCampType::Skirmisher {
                    part(
                        "leaf-crest",
                        &assets.crystal,
                        accent,
                        Vec3::new(side * 0.2, 2.00, 0.14),
                        Vec3::new(0.24, 0.85, 0.28),
                        -side * 0.28,
                        PartMotion::Still,
                    );
                }
                if bruiser {
                    part(
                        "shoulder-crag",
                        &assets.crystal,
                        accent,
                        Vec3::new(side * 0.74, 1.58, 0.0),
                        Vec3::new(0.60, 0.83, 0.55),
                        -side * 0.28,
                        PartMotion::Still,
                    );
                }
            }
            if spitter {
                part(
                    "spitter-muzzle",
                    &assets.block,
                    &assets.brass,
                    Vec3::new(0.0, 0.72, 1.20),
                    Vec3::new(0.46, 0.33, 0.5),
                    0.0,
                    PartMotion::Still,
                );
                for (z, height) in [(-0.68, 0.5), (-0.2, 0.72), (0.28, 0.46)] {
                    part(
                        "back-spine",
                        &assets.crystal,
                        accent,
                        Vec3::new(0.0, 0.94, z),
                        Vec3::new(0.37, height, 0.38),
                        0.0,
                        PartMotion::Still,
                    );
                }
            } else {
                part(
                    "chest-crystal",
                    &assets.crystal,
                    accent,
                    Vec3::new(0.0, 1.05, body_length * 0.45),
                    Vec3::new(0.4, 0.7, 0.23),
                    0.0,
                    PartMotion::Still,
                );
            }
        });
}

/// Bounded state-driven motion creates no entities/assets. Wait for a measured
/// rest pose so normalization never depends on an arbitrary walking frame.
pub(crate) fn animate_creatures(
    time: Res<Time>,
    owners: Query<(&NormalizeModelScale, Option<&NeutralAiStateTag>)>,
    mut parts: Query<(&CreaturePart, &mut Transform)>,
) {
    for (part, mut transform) in &mut parts {
        if matches!(part.motion, PartMotion::Still) {
            continue;
        }
        let Ok((scale, neutral)) = owners.get(part.owner) else {
            continue;
        };
        if scale.head_local_y.is_none() {
            continue;
        }
        let walking = neutral.is_some_and(|state| state.0 == NeutralAiState::Aggro);
        let mut pose = part.rest;
        let phase = time.elapsed_secs() * 8.0 + part.owner.index_u32() as f32 * 0.7;
        match part.motion {
            PartMotion::Leg(side) if walking => {
                // Feet only lift; the rest-ground plane is never penetrated.
                pose.translation.y += (phase.sin() * side).max(0.0) * 0.10;
                pose.translation.z += phase.sin() * side * 0.14;
            }
            PartMotion::Arm(side) if walking => {
                let angle = phase.sin() * side * 0.28;
                pose.rotation = part.rest.rotation * Quat::from_rotation_x(angle);
            }
            _ => {}
        }
        transform.set_if_neq(pose);
    }
}

/// Headless production-system fixture: real primitive bounds and transform
/// propagation, without a renderer, AssetServer, downloads, or a GPU.
#[cfg(test)]
pub(crate) fn test_app(mode: PlayerVisualMode) -> App {
    use bevy::camera::primitives::{Aabb, MeshAabb};
    use bevy::gltf::{Gltf, GltfMesh, GltfNode};
    use bevy::time::TimeUpdateStrategy;
    let mut app = App::new();
    app.add_plugins((MinimalPlugins, TransformPlugin))
        .insert_resource(mode)
        .insert_resource(TimeUpdateStrategy::ManualDuration(
            std::time::Duration::from_secs_f32(1.0 / 60.0),
        ))
        .init_resource::<Assets<Mesh>>()
        .init_resource::<Assets<StandardMaterial>>()
        .init_resource::<Assets<Gltf>>()
        .init_resource::<Assets<GltfNode>>()
        .init_resource::<Assets<GltfMesh>>()
        .add_plugins((
            crate::minions::MinionVisualsPlugin,
            crate::model_scale::ModelScalePlugin,
        ))
        .add_systems(
            PostUpdate,
            |mut commands: Commands,
             meshes: Res<Assets<Mesh>>,
             parts: Query<(Entity, &Mesh3d), Without<Aabb>>| {
                for (entity, mesh) in &parts {
                    if let Some(bounds) = meshes.get(&mesh.0).and_then(MeshAabb::get_aabb) {
                        commands.entity(entity).insert(bounds);
                    }
                }
            },
        );
    app
}
