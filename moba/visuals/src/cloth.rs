//! Secondary motion for capes, veils and hair. Champion models end their joint
//! list with chains named `<strip>.<index>`; each hangs from a body bone and
//! runs as a small Verlet strand after the body has been animated.
use crate::{champion::ActorShell, quality::GraphicsQuality};
use bevy::{mesh::skinning::SkinnedMesh, prelude::*, transform::helper::TransformHelper};

struct Strand {
    parent: Entity,
    joints: Vec<Entity>,
    /// Rest offsets from the previous joint, plus a virtual tip.
    offsets: Vec<Vec3>,
    /// Rest positions in the parent bone's frame, same length as `offsets`.
    rest: Vec<Vec3>,
    points: Vec<Vec3>,
    previous: Vec<Vec3>,
    anchor: Vec3,
}

#[derive(Component)]
pub struct Cloth(Vec<Strand>);

/// Set once per mesh so plain models are inspected a single time.
#[derive(Component)]
struct ClothChecked;

pub(crate) fn plugin(app: &mut App) {
    app.add_systems(
        PostUpdate,
        (bind, simulate)
            .chain()
            .after(bevy::app::AnimationSystems)
            .before(bevy::transform::TransformSystems::Propagate),
    );
}

fn strip(name: &str) -> Option<(&str, usize)> {
    let (strip, index) = name.rsplit_once('.')?;
    Some((strip, index.parse().ok()?))
}

fn bind(
    mut commands: Commands,
    meshes: Query<(Entity, &SkinnedMesh), (Without<ClothChecked>, Without<ActorShell>)>,
    names: Query<(&Name, &Transform, &ChildOf)>,
) {
    for (entity, skin) in &meshes {
        let Some(joints) = skin
            .joints
            .iter()
            .map(|&joint| Some((joint, names.get(joint).ok()?)))
            .collect::<Option<Vec<_>>>()
        else {
            continue;
        };
        let mut strands: Vec<Strand> = Vec::new();
        for (joint, (name, transform, parent)) in joints {
            let Some((_, index)) = strip(name) else {
                continue;
            };
            if index == 0 {
                strands.push(Strand {
                    parent: parent.parent(),
                    joints: vec![joint],
                    offsets: vec![transform.translation],
                    rest: vec![transform.translation],
                    points: Vec::new(),
                    previous: Vec::new(),
                    anchor: Vec3::ZERO,
                });
            } else if let Some(strand) = strands.last_mut()
                && strand.joints.last() == Some(&parent.parent())
            {
                strand.joints.push(joint);
                strand.offsets.push(transform.translation);
                strand
                    .rest
                    .push(strand.rest[index - 1] + transform.translation);
            }
        }
        strands.retain(|strand| strand.joints.len() > 1);
        for strand in &mut strands {
            let tip = *strand.offsets.last().unwrap();
            strand.offsets.push(tip);
            strand.rest.push(*strand.rest.last().unwrap() + tip);
        }
        commands.entity(entity).try_insert(ClothChecked);
        if !strands.is_empty() {
            commands.entity(entity).try_insert(Cloth(strands));
        }
    }
}

fn simulate(
    time: Res<Time>,
    quality: Res<GraphicsQuality>,
    mut cloths: Query<(&mut Cloth, &InheritedVisibility)>,
    mut transforms: ParamSet<(TransformHelper, Query<&mut Transform>)>,
) {
    if !quality.cloth() {
        return;
    }
    let dt = time.delta_secs().clamp(0.0, 1.0 / 30.0);
    let now = time.elapsed_secs_wrapped();
    for (mut cloth, visible) in &mut cloths {
        if !visible.get() {
            continue;
        }
        for (column, strand) in cloth.0.iter_mut().enumerate() {
            let Ok(parent) = transforms.p0().compute_global_transform(strand.parent) else {
                continue;
            };
            let (scale, turn, origin) = parent.to_scale_rotation_translation();
            let world = |p: Vec3| parent.transform_point(p);
            let count = strand.rest.len();
            let back = turn * Vec3::Z;
            if strand.points.len() != count || strand.anchor.distance(origin) > 2.5 {
                strand.points = strand.rest.iter().map(|&p| world(p)).collect();
                strand.previous = strand.points.clone();
            }
            strand.anchor = origin;
            strand.points[0] = world(strand.rest[0]);
            let breeze = Vec3::new(
                (now * 1.1 + column as f32 * 0.7).sin(),
                0.0,
                (now * 0.83 + column as f32 * 0.5).cos(),
            ) * 1.1;
            for i in 1..count {
                let depth = i as f32 / (count - 1) as f32;
                let home = world(strand.rest[i]);
                let point = strand.points[i];
                let drag = 0.93f32.powf(dt * 60.0);
                let velocity = ((point - strand.previous[i]) * drag).clamp_length_max(0.35);
                strand.previous[i] = point;
                let mut next = point + velocity + (Vec3::NEG_Y * 9.0 + breeze * depth) * dt * dt;
                // Authored drape: strong at the shoulders, loose at the hem.
                let pull = 1.0 - (-dt * (11.0 - 7.5 * depth)).exp();
                next = next.lerp(home, pull);
                // Never let a panel swing forward through the body.
                let behind = (next - home).dot(back);
                let limit = 0.03 * scale.x;
                if behind < -limit {
                    next -= back * (behind + limit);
                }
                let anchor = strand.points[i - 1];
                let length = strand.offsets[i].length() * scale.x;
                next = anchor + (next - anchor).normalize_or(Vec3::NEG_Y) * length;
                next.y = next.y.max(origin.y - 1.9 * scale.y);
                strand.points[i] = next;
            }
            let mut poses = transforms.p1();
            let mut rotation = turn;
            for (i, &joint) in strand.joints.iter().enumerate() {
                let aim = (strand.points[i + 1] - strand.points[i]).normalize_or(Vec3::NEG_Y);
                let rest = (rotation * strand.offsets[i + 1]).normalize_or(Vec3::NEG_Y);
                let next = (Quat::from_rotation_arc(rest, aim) * rotation).normalize();
                if let Ok(mut pose) = poses.get_mut(joint) {
                    pose.rotation = (rotation.inverse() * next).normalize();
                }
                rotation = next;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_indexed_strips_are_cloth() {
        assert_eq!(strip("Cape2.3"), Some(("Cape2", 3)));
        assert_eq!(strip("leftHand"), None);
        assert_eq!(strip("mesh.arm"), None);
    }
}
