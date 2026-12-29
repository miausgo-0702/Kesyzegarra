//! Contact shadows that anchor actors and towers on every quality level, plus
//! an elongated soft cast shadow where real shadow maps are off.
use crate::{
    batch::{Batches, EmitSprites, Tile},
    quality::GraphicsQuality,
};
use bevy::prelude::*;

#[derive(Component, Clone, Copy, Debug)]
pub struct ContactShadow {
    pub radius: f32,
    pub height: f32,
    /// Ground relative to the entity's origin.
    pub foot: f32,
}

pub(crate) fn plugin(app: &mut App) {
    app.add_systems(PostUpdate, emit.in_set(EmitSprites));
}

/// Horizontal direction and length of a shadow per metre of height.
pub fn shadow_slope(sun_forward: Vec3) -> Vec2 {
    let down = (-sun_forward.y).max(0.2);
    Vec2::new(sun_forward.x, sun_forward.z) / down
}

fn emit(
    quality: Res<GraphicsQuality>,
    actors: Query<(&ContactShadow, &GlobalTransform, &InheritedVisibility)>,
    sun: Query<&GlobalTransform, With<DirectionalLight>>,
    mut batches: ResMut<Batches>,
) {
    let slope = sun
        .iter()
        .next()
        .map_or(Vec2::new(0.6, -0.6), |sun| shadow_slope(*sun.forward()));
    let cool = |alpha| LinearRgba::new(0.012, 0.018, 0.038, alpha);
    for (shadow, transform, visible) in &actors {
        if !visible.get() {
            continue;
        }
        let ground = transform.translation() + Vec3::Y * (shadow.foot + 0.078);
        let r = shadow.radius;
        batches.ground.sprite(
            Tile::Contact,
            ground,
            Vec3::X * r * 1.35,
            Vec3::Z * r * 1.35,
            cool(0.62),
        );
        if quality.shadow_maps() || shadow.height <= 0.0 {
            continue;
        }
        let along = Vec3::new(slope.x, 0.0, slope.y) * shadow.height;
        let side = along.cross(Vec3::Y).normalize_or(Vec3::X) * r;
        let start = ground - along.normalize_or_zero() * r * 0.35 + Vec3::Y * 0.004;
        batches.ground.quad(
            Tile::Cast,
            [
                start - side,
                start + side,
                start + side + along,
                start - side + along,
            ],
            [[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 1.0]],
            [cool(0.55), cool(0.55), cool(0.30), cool(0.30)],
        );
    }
}
