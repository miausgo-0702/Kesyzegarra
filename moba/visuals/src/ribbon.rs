//! Continuous camera-facing trails for projectiles, dashes and blades.
use crate::batch::{Batches, EmitSprites, Tile};
use bevy::{platform::collections::HashMap, prelude::*};
use std::collections::VecDeque;

#[derive(Component, Clone, Copy, Debug)]
pub struct RibbonTrail {
    pub color: LinearRgba,
    pub width: f32,
    pub life: f32,
    /// Local offset, or both edges of a blade when `edge` is set.
    pub offset: Vec3,
    pub edge: Option<Vec3>,
    /// Record new samples; an inactive trail finishes fading.
    pub active: bool,
}
impl Default for RibbonTrail {
    fn default() -> Self {
        Self {
            color: LinearRgba::WHITE,
            width: 0.16,
            life: 0.28,
            offset: Vec3::ZERO,
            edge: None,
            active: true,
        }
    }
}

struct Sample {
    a: Vec3,
    b: Vec3,
    age: f32,
}
struct Trail {
    look: RibbonTrail,
    samples: VecDeque<Sample>,
}
/// Kept outside the entities, so a trail outlives the projectile it follows.
#[derive(Resource, Default)]
struct Trails(HashMap<Entity, Trail>);

const MAX_SAMPLES: usize = 40;
const TELEPORT: f32 = 6.0;

pub(crate) fn plugin(app: &mut App) {
    app.init_resource::<Trails>()
        .add_systems(PostUpdate, emit.in_set(EmitSprites));
}

fn emit(
    time: Res<Time>,
    mut trails: ResMut<Trails>,
    sources: Query<(Entity, &RibbonTrail, &GlobalTransform, &InheritedVisibility)>,
    camera: Query<&GlobalTransform, With<crate::ambience::VisualsCamera>>,
    mut batches: ResMut<Batches>,
) {
    let dt = time.delta_secs();
    for trail in trails.0.values_mut() {
        for sample in &mut trail.samples {
            sample.age += dt;
        }
        while trail
            .samples
            .back()
            .is_some_and(|s| s.age > trail.look.life)
        {
            trail.samples.pop_back();
        }
    }
    for (entity, look, transform, visible) in &sources {
        if !look.active || !visible.get() {
            continue;
        }
        let a = transform.transform_point(look.offset);
        let b = look.edge.map_or(a, |edge| transform.transform_point(edge));
        let trail = trails.0.entry(entity).or_insert_with(|| Trail {
            look: *look,
            samples: VecDeque::new(),
        });
        trail.look = *look;
        let moved = trail
            .samples
            .front()
            .map_or(f32::MAX, |s| s.a.distance(a).max(s.b.distance(b)));
        if moved < 0.035 {
            continue;
        }
        if moved > TELEPORT && moved < f32::MAX {
            trail.samples.clear();
        }
        trail.samples.push_front(Sample { a, b, age: 0.0 });
        trail.samples.truncate(MAX_SAMPLES);
    }
    trails.0.retain(|_, trail| !trail.samples.is_empty());
    let eye = camera
        .iter()
        .next()
        .map_or(Vec3::Y * 30.0, |c| c.translation());
    for trail in trails.0.values() {
        let look = &trail.look;
        let count = trail.samples.len();
        if count < 2 {
            continue;
        }
        let rails: Vec<_> = (0..count)
            .map(|i| {
                let s = &trail.samples[i];
                let t = (s.age / look.life).clamp(0.0, 1.0);
                let fade = (1.0 - t) * (1.0 - t);
                if look.edge.is_some() {
                    // The sweep thins towards the tip as it ages.
                    return (s.a.lerp(s.b, t * 0.55), s.b, fade);
                }
                let ahead =
                    trail.samples[i.saturating_sub(1)].a - trail.samples[(i + 1).min(count - 1)].a;
                let side =
                    ahead.cross(eye - s.a).normalize_or(Vec3::Y) * look.width * (1.0 - t * 0.8);
                (s.a - side, s.a + side, fade)
            })
            .collect();
        for pair in rails.windows(2) {
            let [(a0, b0, f0), (a1, b1, f1)] = [pair[0], pair[1]];
            let tint = |fade: f32, gain: f32| {
                let mut c = look.color * gain;
                c.alpha = look.color.alpha * fade;
                c
            };
            let body = [tint(f0, 1.0), tint(f0, 1.0), tint(f1, 1.0), tint(f1, 1.0)];
            let (inner, outer) = if look.edge.is_some() {
                (0.02, 0.5)
            } else {
                (0.0, 1.0)
            };
            batches.glow.quad(
                Tile::Contact,
                [a0, b0, b1, a1],
                [[0.5, inner], [0.5, outer], [0.5, outer], [0.5, inner]],
                body,
            );
            if look.edge.is_none() {
                let core = |a: Vec3, b: Vec3| (a.lerp(b, 0.36), a.lerp(b, 0.64));
                let ((c0, d0), (c1, d1)) = (core(a0, b0), core(a1, b1));
                let hot = [tint(f0, 2.6), tint(f0, 2.6), tint(f1, 2.6), tint(f1, 2.6)];
                batches.glow.quad(
                    Tile::Contact,
                    [c0, d0, d1, c1],
                    [[0.5, 0.0], [0.5, 1.0], [0.5, 1.0], [0.5, 0.0]],
                    hot,
                );
            }
        }
    }
}
