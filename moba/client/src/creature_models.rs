//! The colossus, the ember dragon and both armies' minions, cut from their
//! drawing by `art/creatures`. Every model is a set of rigid parts named after
//! their limb; this module finds those parts and moves them.
// i18n-strict

use bevy::light::{NotShadowCaster, NotShadowReceiver};
use bevy::prelude::*;
use grieta_visuals::batch::{Batches, EmitSprites, Tile};
use shared::combat::MinionKind;

use crate::creatures3d::MinionAttackPulse;
use crate::model_scale::{ModelScaleSource, NormalizeModelScale};
use crate::net::{NeutralAiState, NeutralAiStateTag};
use crate::team::Team;

/// Which drawing an actor wears.
#[derive(Component, Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Figure {
    Colossus,
    Dragon,
    Minion(Team, MinionKind),
}

impl Figure {
    const ALL: [Self; 8] = [
        Self::Colossus,
        Self::Dragon,
        Self::Minion(Team::Green, MinionKind::Melee),
        Self::Minion(Team::Green, MinionKind::Caster),
        Self::Minion(Team::Green, MinionKind::Siege),
        Self::Minion(Team::Blue, MinionKind::Melee),
        Self::Minion(Team::Blue, MinionKind::Caster),
        Self::Minion(Team::Blue, MinionKind::Siege),
    ];

    /// Asset name. The home army is drawn in blue, the other one in red.
    fn slug(self) -> &'static str {
        match self {
            Self::Colossus => "golem",
            Self::Dragon => "dragon",
            Self::Minion(Team::Green, MinionKind::Melee) => "knight-blue",
            Self::Minion(Team::Green, MinionKind::Caster) => "mage-blue",
            Self::Minion(Team::Green, MinionKind::Siege) => "cannon-blue",
            Self::Minion(Team::Blue, MinionKind::Melee) => "knight-red",
            Self::Minion(Team::Blue, MinionKind::Caster) => "mage-red",
            Self::Minion(Team::Blue, MinionKind::Siege) => "cannon-red",
        }
    }

    /// Height against the creature reference. Spears and staffs count, so
    /// that both armies stand equally tall under them.
    pub(crate) fn height_scale(self) -> f32 {
        match self {
            Self::Colossus => 5.0,
            Self::Dragon => 5.5,
            Self::Minion(Team::Green, MinionKind::Melee) => 1.62,
            Self::Minion(Team::Blue, MinionKind::Melee) => 2.04,
            Self::Minion(_, MinionKind::Caster) => 1.75,
            Self::Minion(_, MinionKind::Siege) => 1.45,
        }
    }

    /// Radians of gait per walked metre and the reach of a step.
    fn gait(self) -> (f32, f32) {
        match self {
            Self::Colossus => (1.5, 0.42),
            Self::Dragon => (1.6, 0.36),
            Self::Minion(..) => (4.4, 0.62),
        }
    }
}

#[derive(Resource)]
pub(crate) struct CreatureModels {
    models: Vec<(Figure, Handle<WorldAsset>, Handle<bevy::gltf::Gltf>)>,
    fall: Handle<StandardMaterial>,
    falls: [Handle<Mesh>; 4],
}

/// The model of a boss. Its owner's yaw is authoritative only in a fight: a
/// resting boss turns its drawn face to the viewer.
#[derive(Component)]
struct Lair(Entity);

/// Distance walked, for steps that never slide.
#[derive(Component, Default)]
struct Gait {
    last: Option<Vec3>,
    walked: f32,
    speed: f32,
}

#[derive(Component)]
struct Limb {
    owner: Entity,
    rest: Transform,
    part: Part,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Part {
    Trunk,
    Head,
    Arm(Side),
    Forearm(Side),
    Leg(Side),
    Wing(Side),
    Tail,
    Wheel,
    Barrel,
    Flame,
}
/// The viewer's side on the drawing.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Side {
    Left,
    Right,
}
impl Side {
    fn sign(self) -> f32 {
        if self == Self::Left { -1.0 } else { 1.0 }
    }
}

fn part(name: &str) -> Option<Part> {
    use Side::{Left, Right};
    Some(match name {
        "torso" | "body" => Part::Trunk,
        "head" | "neck" => Part::Head,
        "arm.l" => Part::Arm(Left),
        "arm.r" => Part::Arm(Right),
        "fore.l" => Part::Forearm(Left),
        "fore.r" => Part::Forearm(Right),
        "leg.l" | "hind.l" => Part::Leg(Left),
        "leg.r" | "hind.r" => Part::Leg(Right),
        "wing.l" => Part::Wing(Left),
        "wing.r" => Part::Wing(Right),
        "tail" => Part::Tail,
        "barrel" => Part::Barrel,
        "flame" => Part::Flame,
        name if name.starts_with("wheel.") => Part::Wheel,
        _ => return None,
    })
}

pub(crate) fn plugin(app: &mut App) {
    app.add_systems(
        Startup,
        load.after(crate::persistence::load_persistent_client_settings)
            .run_if(crate::sprite::in_models3d()),
    )
    .add_systems(
        Update,
        (rig, walk, animate, face_viewer, pour)
            .chain()
            .after(crate::creatures3d::update_minion_attack_pulses)
            .run_if(crate::sprite::in_models3d()),
    )
    .add_systems(
        PostUpdate,
        sparkle
            .in_set(EmitSprites)
            .run_if(crate::sprite::in_models3d()),
    );
}

/// A sheet of water that leaves the shoulder and drops to the ground.
fn fall_mesh(top: Vec3, foot: Vec3, width: f32, strength: f32) -> Mesh {
    use bevy::asset::RenderAssetUsages;
    use bevy::mesh::{Indices, PrimitiveTopology};
    const STEPS: usize = 12;
    let (mut positions, mut uvs, mut colors) = (Vec::new(), Vec::new(), Vec::new());
    let mut indices = Vec::new();
    for i in 0..=STEPS {
        let t = i as f32 / STEPS as f32;
        // Outward first, then down: a thrown parabola.
        let out = t.sqrt();
        let at = Vec3::new(
            top.x + (foot.x - top.x) * out,
            top.y + (foot.y - top.y) * t,
            top.z + (foot.z - top.z) * out,
        );
        let half = width * (0.42 + 0.22 * t);
        let alpha = strength * (t * 9.0).min(1.0) * ((1.0 - t) * 5.0 + 0.25).min(1.0);
        for side in [-1.0, 1.0] {
            positions.push([at.x + half * side, at.y, at.z]);
            uvs.push([side * 0.5 + 0.5, t * 2.2]);
            colors.push([1.0, 1.0, 1.0, alpha]);
        }
        if i > 0 {
            let k = (i * 2) as u32;
            indices.extend([k - 2, k, k - 1, k - 1, k, k + 1]);
        }
    }
    let normals = vec![[0.0, 0.0, 1.0]; positions.len()];
    Mesh::new(
        PrimitiveTopology::TriangleList,
        RenderAssetUsages::default(),
    )
    .with_inserted_attribute(Mesh::ATTRIBUTE_POSITION, positions)
    .with_inserted_attribute(Mesh::ATTRIBUTE_NORMAL, normals)
    .with_inserted_attribute(Mesh::ATTRIBUTE_UV_0, uvs)
    .with_inserted_attribute(Mesh::ATTRIBUTE_COLOR, colors)
    .with_inserted_indices(Indices::U32(indices))
}

/// Where the colossus' water leaves and lands, in model metres.
const FALLS: [(Vec3, Vec3, f32, f32); 4] = [
    (
        Vec3::new(-0.36, 3.20, 0.62),
        Vec3::new(-0.24, 0.0, 1.12),
        0.20,
        1.0,
    ),
    (
        Vec3::new(1.03, 3.12, 0.50),
        Vec3::new(1.18, 0.0, 0.98),
        0.20,
        1.0,
    ),
    (
        Vec3::new(-0.95, 2.75, -0.62),
        Vec3::new(-0.93, 0.0, -1.12),
        0.22,
        0.55,
    ),
    (
        Vec3::new(0.78, 2.75, -0.66),
        Vec3::new(0.76, 0.0, -1.14),
        0.22,
        0.55,
    ),
];

fn load(
    mut commands: Commands,
    server: Option<Res<AssetServer>>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
) {
    let Some(server) = server else { return };
    let water = server
        .load_builder()
        .with_settings(|settings: &mut bevy::image::ImageLoaderSettings| {
            let mut sampler = bevy::image::ImageSamplerDescriptor::linear();
            sampler.set_address_mode(bevy::image::ImageAddressMode::Repeat);
            settings.sampler = bevy::image::ImageSampler::Descriptor(sampler);
        })
        .load("graphics/waterfall.png");
    commands.insert_resource(CreatureModels {
        models: Figure::ALL
            .into_iter()
            .map(|figure| {
                let path = format!("creatures/{}.glb", figure.slug());
                (
                    figure,
                    server.load(bevy::gltf::GltfAssetLabel::Scene(0).from_asset(path.clone())),
                    server.load(path),
                )
            })
            .collect(),
        fall: materials.add(StandardMaterial {
            base_color: Color::linear_rgb(1.25, 1.35, 1.4),
            base_color_texture: Some(water),
            alpha_mode: AlphaMode::Blend,
            unlit: true,
            double_sided: true,
            cull_mode: None,
            ..default()
        }),
        falls: FALLS
            .map(|(top, foot, width, strength)| meshes.add(fall_mesh(top, foot, width, strength))),
    });
}

/// Dress an actor root. The caller owns its health, name and life cycle.
pub(crate) fn wear(
    commands: &mut Commands,
    owner: Entity,
    figure: Figure,
    models: &CreatureModels,
) {
    let Some((_, scene, gltf)) = models.models.iter().find(|(f, ..)| *f == figure) else {
        return;
    };
    commands.entity(owner).insert((
        figure,
        Gait::default(),
        NormalizeModelScale::scaled_by(figure.height_scale()),
        ModelScaleSource {
            gltf: gltf.clone(),
            key: figure.slug().to_owned(),
        },
    ));
    commands.entity(owner).with_children(|parent| {
        let mut model = parent.spawn((
            WorldAssetRoot(scene.clone()),
            Transform::IDENTITY,
            Visibility::default(),
            Name::new("CreatureModel"),
        ));
        if figure == Figure::Colossus {
            model.with_children(|parent| {
                for fall in &models.falls {
                    parent.spawn((
                        Mesh3d(fall.clone()),
                        MeshMaterial3d(models.fall.clone()),
                        NotShadowCaster,
                        NotShadowReceiver,
                        Pickable::IGNORE,
                        Name::new("CreatureWater"),
                    ));
                }
            });
        }
        if !matches!(figure, Figure::Minion(..)) {
            model.insert(Lair(owner));
        }
    });
}

fn rig(
    mut commands: Commands,
    fresh: Query<(Entity, &Name, &Transform), Added<Name>>,
    parents: Query<&ChildOf>,
    figures: Query<(), With<Figure>>,
) {
    if figures.is_empty() {
        return;
    }
    for (entity, name, rest) in &fresh {
        let Some(part) = part(name) else { continue };
        if let Some(owner) = parents
            .iter_ancestors(entity)
            .find(|parent| figures.contains(*parent))
        {
            commands.entity(entity).try_insert(Limb {
                owner,
                rest: *rest,
                part,
            });
        }
    }
}

fn walk(time: Res<Time>, mut owners: Query<(&Transform, &mut Gait)>) {
    let dt = time.delta_secs();
    if dt <= 0.0 {
        return;
    }
    for (at, mut gait) in &mut owners {
        let step = gait
            .last
            .map_or(0.0, |last| at.translation.xz().distance(last.xz()));
        gait.last = Some(at.translation);
        // A respawn or a correction is not a stride.
        let step = if step > 1.5 { 0.0 } else { step };
        gait.walked = (gait.walked + step).rem_euclid(1000.0);
        gait.speed += (step / dt - gait.speed) * (dt * 9.0).min(1.0);
    }
}

struct Mood {
    figure: Figure,
    time: f32,
    phase: f32,
    walked: f32,
    /// 0 at rest, 1 at full stride.
    pace: f32,
    /// 1 at the release of an attack, back to 0.
    strike: f32,
    angry: bool,
}

/// Rotation about the joint and a shift in the parent's metres.
fn pose(part: Part, mood: &Mood) -> (Quat, Vec3, Vec3) {
    let (rate, reach) = mood.figure.gait();
    let stride = (mood.walked * rate).sin() * mood.pace;
    let breath = (mood.time * 1.6 + mood.phase).sin();
    let giant = !matches!(mood.figure, Figure::Minion(..));
    // A cornered giant pounds the ground with one fist and then the other.
    let pound = |side: f32| {
        let beat = (mood.time * 2.3 + mood.phase).sin() * side;
        if mood.angry {
            beat.max(0.0).powi(2) * (1.0 - mood.pace)
        } else {
            0.0
        }
    };
    match part {
        Part::Trunk => match mood.figure {
            Figure::Minion(_, MinionKind::Siege) => (
                Quat::from_rotation_x(-0.10 * mood.strike),
                Vec3::new(
                    0.0,
                    ((mood.walked * 9.0).sin() * 0.012) * mood.pace,
                    -0.10 * mood.strike,
                ),
                Vec3::ONE,
            ),
            _ => {
                let bob = (mood.walked * rate * 2.0).cos() * mood.pace;
                (
                    Quat::from_rotation_z(stride * 0.05)
                        * Quat::from_rotation_x(0.06 * mood.pace + 0.16 * mood.strike),
                    Vec3::Y * (bob * if giant { 0.05 } else { 0.035 } + breath * 0.008),
                    Vec3::ONE + Vec3::new(0.006, 0.004, 0.010) * breath,
                )
            }
        },
        Part::Head => (
            Quat::from_rotation_y((mood.time * 0.7 + mood.phase).sin() * 0.10)
                * Quat::from_rotation_x(breath * 0.035 - 0.12 * mood.strike),
            Vec3::ZERO,
            Vec3::ONE,
        ),
        Part::Arm(side) => {
            let swing = -side.sign() * stride * reach * if giant { 0.6 } else { 0.35 };
            let strike = match (mood.figure, side) {
                // The blade falls; the shield only braces.
                (Figure::Minion(_, MinionKind::Melee), Side::Right) => -1.25 * mood.strike,
                (Figure::Minion(_, MinionKind::Melee), Side::Left) => 0.25 * mood.strike,
                // Each mage holds its staff on another side: both hands rise.
                (Figure::Minion(..), _) => -0.60 * mood.strike,
                _ => -0.95 * pound(side.sign()),
            };
            (
                Quat::from_rotation_x(swing + strike + breath * 0.02)
                    * Quat::from_rotation_z(side.sign() * breath * 0.015),
                Vec3::Z * 0.10 * mood.strike,
                Vec3::ONE,
            )
        }
        // The colossus bends its elbows; for the dragon these are forelegs.
        Part::Forearm(side) if mood.figure == Figure::Dragon => (
            Quat::from_rotation_x(side.sign() * stride * reach - 0.35 * pound(side.sign())),
            Vec3::ZERO,
            Vec3::ONE,
        ),
        Part::Forearm(side) => (
            Quat::from_rotation_x(-0.12 * stride.abs() - 0.45 * pound(side.sign()) + breath * 0.02),
            Vec3::ZERO,
            Vec3::ONE,
        ),
        Part::Leg(side) => {
            let lift = (mood.walked * rate).cos() * side.sign();
            (
                Quat::from_rotation_x(side.sign() * stride * reach),
                Vec3::Y * lift.max(0.0) * mood.pace * if giant { 0.10 } else { 0.05 },
                Vec3::ONE,
            )
        }
        Part::Wing(side) => {
            let speed = if mood.angry { 4.6 } else { 1.5 };
            let beat = (mood.time * speed + mood.phase).sin();
            let span = if mood.angry { 0.42 } else { 0.11 };
            (
                Quat::from_rotation_z(side.sign() * beat * span)
                    * Quat::from_rotation_y(side.sign() * (0.18 + beat * span * 0.4)),
                Vec3::ZERO,
                Vec3::ONE,
            )
        }
        Part::Tail => (
            Quat::from_rotation_y((mood.time * 1.1 + mood.phase).sin() * 0.16)
                * Quat::from_rotation_x(breath * 0.05),
            Vec3::ZERO,
            Vec3::ONE,
        ),
        Part::Wheel => (
            Quat::from_rotation_x((mood.walked / 0.36) % std::f32::consts::TAU),
            Vec3::ZERO,
            Vec3::ONE,
        ),
        Part::Barrel => (
            Quat::from_rotation_x(-0.10 * mood.strike),
            Vec3::new(0.0, -0.03, -0.16) * mood.strike,
            Vec3::ONE,
        ),
        Part::Flame => {
            let lick = (mood.time * 13.0 + mood.phase).sin() * 0.5
                + (mood.time * 7.3 + mood.phase * 2.0).sin() * 0.5;
            (
                Quat::from_rotation_z(lick * 0.12),
                Vec3::ZERO,
                Vec3::new(1.0 - lick * 0.1, 1.05 + lick * 0.22, 1.0 - lick * 0.1),
            )
        }
    }
}

fn animate(
    time: Res<Time>,
    owners: Query<(
        &Figure,
        &Gait,
        Option<&MinionAttackPulse>,
        Option<&NeutralAiStateTag>,
    )>,
    mut limbs: Query<(&Limb, &mut Transform)>,
) {
    let now = time.elapsed_secs_wrapped();
    for (limb, mut at) in &mut limbs {
        let Ok((figure, gait, pulse, state)) = owners.get(limb.owner) else {
            continue;
        };
        let mood = Mood {
            figure: *figure,
            time: now,
            phase: (limb.owner.index_u32() % 97) as f32 * 0.7,
            walked: gait.walked,
            pace: (gait.speed / 1.4).clamp(0.0, 1.0),
            strike: pulse.map_or(0.0, MinionAttackPulse::strength),
            angry: state.is_some_and(|state| state.0 == NeutralAiState::Aggro),
        };
        let (turn, shift, scale) = pose(limb.part, &mood);
        at.set_if_neq(Transform {
            translation: limb.rest.translation + shift,
            rotation: limb.rest.rotation * turn,
            scale: limb.rest.scale * scale,
        });
    }
}

fn face_viewer(
    time: Res<Time>,
    camera: Query<&GlobalTransform, With<crate::camera::MainCamera>>,
    owners: Query<(&Transform, &Gait, Option<&NeutralAiStateTag>), Without<Lair>>,
    mut models: Query<(&Lair, &mut Transform)>,
) {
    let Some(camera) = camera.iter().next() else {
        return;
    };
    let back = camera.back();
    for (lair, mut at) in &mut models {
        let Ok((owner, gait, state)) = owners.get(lair.0) else {
            continue;
        };
        let resting =
            gait.speed < 0.2 && !state.is_some_and(|state| state.0 == NeutralAiState::Aggro);
        let yaw = if resting {
            owner.rotation.inverse() * Quat::from_rotation_y(back.x.atan2(back.z))
        } else {
            Quat::IDENTITY
        };
        // The view is steep: rear up a little towards it, or only a back shows.
        let ahead = owner.rotation * yaw * Vec3::Z;
        let toward = ahead.xz().dot(back.xz().normalize_or_zero()).max(0.0);
        let goal = yaw * Quat::from_rotation_x(-0.36 * toward);
        let step = 1.0 - (-3.5 * time.delta_secs()).exp();
        let next = at.rotation.slerp(goal, step);
        if at.rotation.angle_between(next) > 0.0005 {
            at.rotation = next;
        }
    }
}

/// The painted streaks slide down the falls.
fn pour(
    time: Res<Time>,
    models: Option<Res<CreatureModels>>,
    figures: Query<&Figure>,
    mut materials: ResMut<Assets<StandardMaterial>>,
) {
    let Some(models) = models else { return };
    if figures.iter().any(|figure| *figure == Figure::Colossus)
        && let Some(mut water) = materials.get_mut(&models.fall)
    {
        let slide = (time.elapsed_secs_wrapped() * 1.15).fract();
        water.uv_transform = bevy::math::Affine2::from_translation(Vec2::new(0.0, -slide));
    }
}

fn noise(n: u32) -> f32 {
    let x = n.wrapping_mul(0x9E37_79B9) ^ (n >> 7).wrapping_mul(0x85eb_ca6b);
    ((x ^ (x >> 15)) & 0xffff) as f32 / 65535.0
}

/// Spray at the foot of the falls and embers around the dragon.
fn sparkle(
    time: Res<Time>,
    quality: Option<Res<grieta_visuals::GraphicsQuality>>,
    camera: Query<&GlobalTransform, With<crate::camera::MainCamera>>,
    creatures: Query<(&Lair, &GlobalTransform, &InheritedVisibility)>,
    figures: Query<&Figure>,
    batches: Option<ResMut<Batches>>,
) {
    let (Some(mut batches), Some(quality), Some(camera)) = (batches, quality, camera.iter().next())
    else {
        return;
    };
    let count = [6, 14, 22, 32][*quality as usize];
    let (right, up) = (*camera.right(), *camera.up());
    let now = time.elapsed_secs_wrapped();
    for (Lair(entity), root, visible) in &creatures {
        let Ok(figure) = figures.get(*entity) else {
            continue;
        };
        if !visible.get() || root.translation().distance(camera.translation()) > 70.0 {
            continue;
        }
        let seed = entity.index_u32().wrapping_mul(131);
        let puff = |i: u32, life: f32| {
            let shift = noise(seed + i * 7);
            let age = (now / life + shift).fract();
            let turn = (now / life + shift).floor() as u32;
            let at = seed + i * 31 + turn.wrapping_mul(977);
            (age, noise(at), noise(at + 1), noise(at + 2))
        };
        match figure {
            Figure::Colossus => {
                for i in 0..count {
                    let (age, a, b, c) = puff(i, 0.75);
                    let foot = FALLS[(i % 4) as usize];
                    let world = root.transform_point(
                        foot.1 + Vec3::new((a - 0.5) * 0.5, 0.0, (b - 0.5) * 0.5) * (0.4 + age),
                    ) + Vec3::Y * (age * (1.0 - age) * 1.6 * (0.4 + c) + 0.08);
                    let size = 0.10 + 0.32 * age;
                    batches.glow.sprite(
                        Tile::Glow,
                        world,
                        right * size,
                        up * size,
                        LinearRgba::new(0.62, 0.86, 0.95, 0.34 * (1.0 - age) * foot.3),
                    );
                }
            }
            Figure::Dragon => {
                for i in 0..count {
                    let (age, a, b, c) = puff(i, 2.4);
                    let world = root.transform_point(Vec3::new(
                        (a - 0.5) * 3.4,
                        0.4 + c * 2.6 + age * 1.5,
                        (b - 0.5) * 2.6,
                    )) + Vec3::X * (now * 1.7 + a * 9.0).sin() * 0.18;
                    let size = 0.05 + 0.05 * c;
                    let fade = (age * 6.0).min(1.0) * (1.0 - age);
                    batches.glow.sprite(
                        Tile::Glow,
                        world,
                        right * size,
                        up * size,
                        LinearRgba::new(3.2, 1.15 + b * 0.6, 0.22, 0.9 * fade),
                    );
                }
            }
            Figure::Minion(..) => {}
        }
    }
}

#[cfg(test)]
impl CreatureModels {
    /// Every figure without a loaded scene, for apps that have no renderer.
    pub(crate) fn blank() -> Self {
        Self {
            models: Figure::ALL
                .into_iter()
                .map(|figure| (figure, Handle::default(), Handle::default()))
                .collect(),
            fall: Handle::default(),
            falls: std::array::from_fn(|_| Handle::default()),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn nodes(figure: Figure) -> Vec<String> {
        let path = format!(
            "{}/assets/creatures/{}.glb",
            env!("CARGO_MANIFEST_DIR"),
            figure.slug()
        );
        let bytes = std::fs::read(path).expect("shipped creature");
        let length = u32::from_le_bytes(bytes[12..16].try_into().unwrap()) as usize;
        let json: serde_json::Value = serde_json::from_slice(&bytes[20..20 + length]).unwrap();
        json["nodes"]
            .as_array()
            .unwrap()
            .iter()
            .map(|node| node["name"].as_str().unwrap().to_owned())
            .collect()
    }

    #[test]
    fn every_shipped_part_has_a_motion() {
        for figure in Figure::ALL {
            let names = nodes(figure);
            assert!(names.len() >= 4, "{figure:?}: {names:?}");
            for name in &names {
                assert!(part(name).is_some(), "{figure:?} has an idle part {name}");
            }
            assert!(names.iter().any(|name| part(name) == Some(Part::Trunk)));
        }
    }

    #[test]
    fn resting_limbs_stay_put_and_strikes_recover() {
        let mood = |strike, pace| Mood {
            figure: Figure::Minion(Team::Green, MinionKind::Melee),
            time: 0.0,
            phase: 0.0,
            walked: 0.4,
            pace,
            strike,
            angry: false,
        };
        let sword = Part::Arm(Side::Right);
        let (rest, shift, _) = pose(sword, &mood(0.0, 0.0));
        assert!(rest.angle_between(Quat::IDENTITY) < 0.05 && shift == Vec3::ZERO);
        let (blow, ..) = pose(sword, &mood(1.0, 0.0));
        assert!(blow.angle_between(rest) > 1.0);
        let (left, ..) = pose(Part::Leg(Side::Left), &mood(0.0, 1.0));
        let (right, ..) = pose(Part::Leg(Side::Right), &mood(0.0, 1.0));
        assert!(left.x * right.x < 0.0, "legs alternate");
    }
}
