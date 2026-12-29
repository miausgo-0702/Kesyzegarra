//! Short-lived marks projected onto the flat arena floor.
use crate::batch::{Batches, EmitSprites, Tile};
use bevy::prelude::*;

/// Ask for one ground mark. Purely cosmetic; bursts beyond the pool replace
/// the oldest marks.
#[derive(Message, Clone, Copy, Debug)]
pub struct GroundDecal {
    pub tile: Tile,
    pub at: Vec3,
    pub radius: f32,
    pub angle: f32,
    pub color: LinearRgba,
    pub life: f32,
    /// Emissive marks glow and bloom; the others stain the ground.
    pub glow: bool,
    /// Final size relative to the first frame, for rings that expand.
    pub grow: f32,
}
impl Default for GroundDecal {
    fn default() -> Self {
        Self {
            tile: Tile::Scorch,
            at: Vec3::ZERO,
            radius: 1.0,
            angle: 0.0,
            color: LinearRgba::new(0.02, 0.015, 0.012, 0.75),
            life: 4.0,
            glow: false,
            grow: 1.0,
        }
    }
}

const CAPACITY: usize = 72;
#[derive(Resource, Default)]
struct Marks(std::collections::VecDeque<(GroundDecal, f32)>);

pub(crate) fn plugin(app: &mut App) {
    app.add_message::<GroundDecal>()
        .init_resource::<Marks>()
        .add_systems(PostUpdate, emit.in_set(EmitSprites));
}

/// Fast attack, long hold and a smooth tail.
fn envelope(age: f32, life: f32) -> f32 {
    let t = (age / life).clamp(0.0, 1.0);
    (age / 0.05).min(1.0) * (1.0 - ((t - 0.35) / 0.65).max(0.0).powi(2))
}

fn emit(
    time: Res<Time>,
    mut requests: MessageReader<GroundDecal>,
    mut marks: ResMut<Marks>,
    mut batches: ResMut<Batches>,
) {
    for request in requests.read() {
        if marks.0.len() == CAPACITY {
            marks.0.pop_front();
        }
        marks.0.push_back((*request, 0.0));
    }
    let dt = time.delta_secs();
    for (_, age) in &mut marks.0 {
        *age += dt;
    }
    marks.0.retain(|(mark, age)| *age < mark.life);
    for (index, (mark, age)) in marks.0.iter().enumerate() {
        let t = age / mark.life;
        let size = mark.radius * (1.0 + (mark.grow - 1.0) * (1.0 - (1.0 - t).powi(3)));
        let (sin, cos) = mark.angle.sin_cos();
        let x = Vec3::new(cos, 0.0, sin) * size;
        let z = Vec3::new(-sin, 0.0, cos) * size;
        let mut color = mark.color;
        color.alpha *= envelope(*age, mark.life);
        // Distinct heights keep overlapping marks from fighting for depth.
        let at = Vec3::new(
            mark.at.x,
            mark.at.y + 0.088 + index as f32 * 0.0006,
            mark.at.z,
        );
        let layer = if mark.glow {
            &mut batches.glow
        } else {
            &mut batches.ground
        };
        layer.sprite(mark.tile, at, x, z, color);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn marks_fade_in_hold_and_end_invisible() {
        assert_eq!(envelope(0.0, 4.0), 0.0);
        assert_eq!(envelope(1.0, 4.0), 1.0);
        assert!(envelope(4.0, 4.0).abs() < 1e-5);
    }
}
