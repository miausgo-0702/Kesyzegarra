//! Limbs a champion never swings, such as a perch arm. The model marks the
//! joint (`heldPoseV1`: a local rotation); it wins over every animation clip.
use bevy::{gltf::GltfExtras, prelude::*};

#[derive(Component)]
struct HeldPose(Quat);

pub(crate) fn plugin(app: &mut App) {
    app.add_systems(
        PostUpdate,
        (read, hold)
            .chain()
            .after(bevy::app::AnimationSystems)
            .before(bevy::transform::TransformSystems::Propagate),
    );
}

fn parse(extras: &str) -> Option<Quat> {
    let value: serde_json::Value = serde_json::from_str(extras).ok()?;
    let turn: [f32; 4] = serde_json::from_value(value.get("heldPoseV1")?.clone()).ok()?;
    let turn = Quat::from_array(turn);
    (turn.is_finite() && turn.length_squared() > 0.5).then(|| turn.normalize())
}

fn read(mut commands: Commands, joints: Query<(Entity, &GltfExtras), Added<GltfExtras>>) {
    for (entity, extras) in &joints {
        if let Some(turn) = parse(&extras.value) {
            commands.entity(entity).try_insert(HeldPose(turn));
        }
    }
}

fn hold(mut joints: Query<(&HeldPose, &mut Transform)>) {
    for (pose, mut transform) in &mut joints {
        transform.rotation = pose.0;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_marked_joints_are_held() {
        assert_eq!(parse(r#"{"heldPoseV1":[0,0,0,1]}"#), Some(Quat::IDENTITY));
        assert_eq!(parse(r#"{"heldPoseV1":[0,0,0,0]}"#), None);
        assert_eq!(parse(r#"{"clothChainsV1":[]}"#), None);
        assert_eq!(parse("not json"), None);
    }
}
