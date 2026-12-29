//! Drifting pollen, fireflies and slanted light shafts around the view.
use crate::{
    batch::{Batches, EmitSprites, Tile},
    quality::GraphicsQuality,
};
use bevy::prelude::*;

/// The battlefield camera, used to face sprites and to centre the ambience.
#[derive(Component)]
pub struct VisualsCamera;

/// Off outside a running match.
#[derive(Resource, Default)]
pub struct Ambience {
    pub active: bool,
}

pub(crate) fn plugin(app: &mut App) {
    app.init_resource::<Ambience>()
        .add_systems(PostUpdate, emit.in_set(EmitSprites));
}

fn hash(n: u32) -> f32 {
    let mut x = n.wrapping_mul(0x9E37_79B9) ^ 0x5bd1_e995;
    x = (x ^ (x >> 15)).wrapping_mul(0x85eb_ca6b);
    x = (x ^ (x >> 13)).wrapping_mul(0xc2b2_ae35);
    ((x ^ (x >> 16)) & 0xffff) as f32 / 65535.0
}

/// Where the middle of the screen meets the ground.
pub fn focus(camera: &GlobalTransform) -> Vec3 {
    let origin = camera.translation();
    let forward = *camera.forward();
    if forward.y > -0.05 {
        return origin.with_y(0.0) + forward * 20.0;
    }
    origin + forward * (origin.y / -forward.y)
}

fn emit(
    time: Res<Time>,
    ambience: Res<Ambience>,
    quality: Res<GraphicsQuality>,
    camera: Query<&GlobalTransform, With<VisualsCamera>>,
    sun: Query<&GlobalTransform, With<DirectionalLight>>,
    mut batches: ResMut<Batches>,
) {
    let (true, Some(camera)) = (ambience.active, camera.iter().next()) else {
        return;
    };
    let t = time.elapsed_secs_wrapped();
    let center = focus(camera);
    let (right, up) = (*camera.right(), *camera.up());
    const BOX: Vec3 = Vec3::new(46.0, 9.0, 40.0);
    for i in 0..quality.motes() {
        let seed = Vec3::new(hash(i * 3), hash(i * 3 + 1), hash(i * 3 + 2));
        let phase = seed.x * 40.0;
        let world = seed * BOX
            + Vec3::new(
                t * 0.35 + (t * 0.5 + phase).sin() * 0.6,
                (t * 0.31 + phase).sin() * 0.7,
                t * 0.21 + (t * 0.43 + phase).cos() * 0.6,
            );
        // Wrap a world-anchored field around the view: motes never follow it.
        let corner = center - BOX * Vec3::new(0.5, 0.0, 0.5);
        let p = Vec3::new(
            corner.x + (world.x - corner.x).rem_euclid(BOX.x),
            0.3 + world.y.rem_euclid(BOX.y),
            corner.z + (world.z - corner.z).rem_euclid(BOX.z),
        );
        let edge = ((p - center) / BOX * 2.0).abs();
        let fade = (1.0 - edge.x.max(edge.z).powi(4)).max(0.0);
        let twinkle = 0.55 + 0.45 * (t * (1.0 + seed.y * 2.0) + phase * 3.0).sin();
        let firefly = i % 5 == 0;
        let (color, size) = if firefly {
            (
                LinearRgba::new(1.5, 1.7, 0.55, 0.75 * fade * twinkle * twinkle),
                0.12,
            )
        } else {
            (
                LinearRgba::new(0.95, 0.90, 0.70, 0.30 * fade * twinkle),
                0.045 + seed.z * 0.04,
            )
        };
        batches
            .glow
            .sprite(Tile::Glow, p, right * size, up * size, color);
    }
    let Some(sun) = sun.iter().next().filter(|_| quality.light_shafts()) else {
        return;
    };
    let along = -*sun.forward();
    const CELL: f32 = 15.0;
    let base = (center / CELL).floor();
    for dz in -2..=2 {
        for dx in -2..=2 {
            let (cx, cz) = (base.x as i32 + dx, base.z as i32 + dz);
            let id = (cx.wrapping_mul(7349) ^ cz.wrapping_mul(19249)) as u32;
            if hash(id) < 0.52 {
                continue;
            }
            let foot = Vec3::new(
                (cx as f32 + hash(id ^ 11)) * CELL,
                0.0,
                (cz as f32 + hash(id ^ 23)) * CELL,
            );
            let toward = (camera.translation() - foot).normalize_or(Vec3::Y);
            let side = along.cross(toward).normalize_or(Vec3::X);
            let breathe = 0.55 + 0.45 * (t * 0.23 + hash(id ^ 5) * 6.3).sin();
            let edge = ((foot - center) / (CELL * 2.4)).length();
            let alpha = 0.085 * breathe * (1.0 - edge * edge).max(0.0);
            for k in 0..3 {
                let lane = foot + side * (k as f32 - 1.0) * 1.9;
                let half = side * (0.65 + hash(id ^ (k + 40)) * 1.1);
                let tip = lane + along * 15.0;
                let low =
                    LinearRgba::new(1.0, 0.86, 0.58, alpha * (0.6 + hash(id ^ (k + 60)) * 0.6));
                let high = low.with_alpha(0.0);
                batches.glow.quad(
                    Tile::Contact,
                    [lane - half, lane + half, tip + half * 1.3, tip - half * 1.3],
                    [[0.0, 0.5], [1.0, 0.5], [1.0, 0.5], [0.0, 0.5]],
                    [low, low, high, high],
                );
            }
        }
    }
}
