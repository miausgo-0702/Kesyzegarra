use bevy::prelude::*;

use crate::player::PLAYER_SIZE;
use crate::team::Team;

pub(crate) const BASE_PAD_SIZE: f32 = shared::map::BASE_PAD_SIZE;
pub(crate) const BASE_PAD_HEIGHT: f32 = 0.7;
/// Horizontal length of the walk-up ramps around each base pad. Characters
/// ascend/descend over this distance (League-style client-side fake: the
/// server keeps a flat ground plane, only the rendered height changes).
pub(crate) const PAD_RAMP_LENGTH: f32 = 6.0 * shared::map::WORLD_SCALE;
/// Blocks whose center is within this distance of a neutral-camp or
/// boss-pit anchor get no decorative box (the creature must be visible).
const JUNGLE_BLOCK_CLEARANCE: f32 = 10.0;
const PLAYER_SPAWN_OFFSET: f32 = 7.0;
pub(crate) const LANE_WIDTH: f32 = shared::map::LANE_WIDTH;
const LANE_EDGE_PADDING: f32 = shared::map::LANE_EDGE_PADDING;
pub(crate) const RIVER_WIDTH: f32 = shared::map::RIVER_WIDTH;
pub(crate) const ARAM_BOARD_HALF_EXTENTS: Vec2 = Vec2::new(
    25.0 * shared::map::ARAM_ART_SCALE,
    11.0 * shared::map::ARAM_ART_SCALE,
);
/// Fraction of the map size where the outer jungle blocks/camps sit
/// (mirrors `JUNGLE_MAP_OUTER_FRAC` in server/src/balance.rs).
const JUNGLE_MAP_OUTER_FRAC: f32 = 0.34;
/// Fraction of the map size for the inner jungle blocks/camps
/// (mirrors `JUNGLE_MAP_INNER_FRAC` in server/src/balance.rs).
const JUNGLE_MAP_INNER_FRAC: f32 = 0.22;
/// Fraction of the map size for the two mid jungle blocks.
const JUNGLE_MAP_MID_FRAC: f32 = 0.28;

/// Height of one pad's walkable surface at an offset (dx, dz) from the pad
/// center. Full height on the scaled base top, linear ramp over `PAD_RAMP_LENGTH`
/// beyond each edge (ramp slabs span the pad plus both corner extensions),
/// zero outside.
fn pad_surface_height(dx: f32, dz: f32) -> f32 {
    let half = BASE_PAD_SIZE * 0.5;
    let reach = half + PAD_RAMP_LENGTH;
    let ax = dx.abs();
    let az = dz.abs();
    if ax > reach || az > reach {
        return 0.0;
    }
    if ax <= half && az <= half {
        return BASE_PAD_HEIGHT;
    }
    let mut height: f32 = 0.0;
    if ax > half {
        let t = ((ax - half) / PAD_RAMP_LENGTH).clamp(0.0, 1.0);
        height = height.max(BASE_PAD_HEIGHT * (1.0 - t));
    }
    if az > half {
        let t = ((az - half) / PAD_RAMP_LENGTH).clamp(0.0, 1.0);
        height = height.max(BASE_PAD_HEIGHT * (1.0 - t));
    }
    height
}

#[derive(Resource, Clone, Copy)]
pub struct MapLayout {
    pub home_spawn: Vec3,
    pub away_spawn: Vec3,
    pub min: Vec2,
    pub max: Vec2,
    pub(crate) aram: bool,
}

impl Default for MapLayout {
    fn default() -> Self {
        Self::from_geometry(shared::map::geometry(), false)
    }
}

impl MapLayout {
    fn from_geometry(geometry: shared::map::ArenaGeometry, aram: bool) -> Self {
        Self {
            home_spawn: Vec3::new(geometry.home[0], PLAYER_SIZE * 0.5, geometry.home[1]),
            away_spawn: Vec3::new(geometry.away[0], PLAYER_SIZE * 0.5, geometry.away[1]),
            min: Vec2::from_array(geometry.bounds.min),
            max: Vec2::from_array(geometry.bounds.max),
            aram,
        }
    }

    pub(crate) fn aram() -> Self {
        Self::from_geometry(shared::map::aram_geometry(), true)
    }

    pub(crate) fn is_aram(self) -> bool {
        self.aram
    }

    pub(crate) fn navigation(self) -> &'static shared::navigation::NavigationMap {
        if self.is_aram() {
            shared::navigation::aram_navigation()
        } else {
            shared::navigation::world_navigation()
        }
    }

    pub fn size(self) -> Vec2 {
        self.max - self.min
    }

    pub fn clamp_position(self, world_pos: Vec3) -> Vec3 {
        Vec3::new(
            world_pos.x.clamp(self.min.x, self.max.x),
            world_pos.y,
            world_pos.z.clamp(self.min.y, self.max.y),
        )
    }

    pub fn team_spawn(self, team: Team) -> Vec3 {
        let base = match team {
            Team::Green => self.home_spawn,
            Team::Blue => self.away_spawn,
        };
        let mut dir = Vec3::new(-base.x, 0.0, -base.z);
        if dir.length_squared() > 0.0001 {
            dir = dir.normalize();
        } else {
            dir = Vec3::ZERO;
        }
        base + Vec3::new(
            dir.x * PLAYER_SPAWN_OFFSET,
            0.0,
            dir.z * PLAYER_SPAWN_OFFSET,
        )
    }

    pub fn center_lane_distance(self) -> f32 {
        Vec2::new(
            self.away_spawn.x - self.home_spawn.x,
            self.away_spawn.z - self.home_spawn.z,
        )
        .length()
    }

    /// Offset from the arena edge to the outer lane center lines.
    fn lane_edge_offset(self) -> f32 {
        LANE_EDGE_PADDING + LANE_WIDTH * 0.5
    }

    /// Lane-center polylines in the XZ plane, ordered Mid, Top, Bot.
    ///
    /// These control points match the Verdant export and the 2D renderer and
    /// mirror the server's `lane_control_points` (server/src/world.rs).
    pub(crate) fn lane_polylines(self) -> [Vec<Vec2>; 3] {
        if self.is_aram() {
            return [
                vec![self.home_spawn.xz(), self.away_spawn.xz()],
                vec![],
                vec![],
            ];
        }
        [
            shared::map::Lane::Mid,
            shared::map::Lane::Top,
            shared::map::Lane::Bot,
        ]
        .map(|lane| {
            shared::map::lane_points(lane)
                .into_iter()
                .map(Vec2::from_array)
                .collect()
        })
    }

    /// River center line in the XZ plane (NW corner to SE corner).
    pub(crate) fn river_polyline(self) -> [Vec2; 2] {
        if self.is_aram() {
            return [
                Vec2::new(0.0, -ARAM_BOARD_HALF_EXTENTS.y),
                Vec2::new(0.0, ARAM_BOARD_HALF_EXTENTS.y),
            ];
        }
        let lane_edge_offset = self.lane_edge_offset();
        [
            Vec2::new(self.min.x + lane_edge_offset, self.max.y - lane_edge_offset),
            Vec2::new(self.max.x - lane_edge_offset, self.min.y + lane_edge_offset),
        ]
    }

    /// XZ centers of the ten legacy jungle regions, retained for 2D tiles.
    pub(crate) fn jungle_block_centers(self) -> [Vec2; 10] {
        let map_size = self.size().x;
        let outer = map_size * JUNGLE_MAP_OUTER_FRAC;
        let inner = map_size * JUNGLE_MAP_INNER_FRAC;
        let mid = map_size * JUNGLE_MAP_MID_FRAC;
        [
            Vec2::new(-outer, inner),
            Vec2::new(-inner, outer),
            Vec2::new(-outer, -inner),
            Vec2::new(-inner, -outer),
            Vec2::new(outer, inner),
            Vec2::new(inner, outer),
            Vec2::new(outer, -inner),
            Vec2::new(inner, -outer),
            Vec2::new(0.0, mid),
            Vec2::new(0.0, -mid),
        ]
    }

    /// Walkable ground height at an XZ position: `BASE_PAD_HEIGHT` on top of
    /// either base pad, a linear descent along the ramp band around it, and
    /// 0.0 on open ground. Matches the rendered pad + ramp-slab geometry:
    /// side ramps extend `PAD_RAMP_LENGTH` past the pad corners and overlap
    /// there, so the corner height is the max of the two slabs.
    pub fn terrain_height(self, x: f32, z: f32) -> f32 {
        if self.is_aram() {
            return 0.0;
        }
        let home = pad_surface_height(x - self.home_spawn.x, z - self.home_spawn.z);
        let away = pad_surface_height(x - self.away_spawn.x, z - self.away_spawn.z);
        home.max(away)
    }

    /// Ground height under feet in 3D. The painted arena is level: its steps and
    /// banks are drawn, and the camera never shows them from the side.
    pub fn terrain_height_3d(self, x: f32, z: f32) -> f32 {
        if self.is_aram() {
            // The authored deck ends at 4.42 board units, with a 0.40-unit
            // ramp to the path. Keep feet on that surface as it crosses the chasm.
            const RAMP_START: f32 = 4.42 * shared::map::ARAM_ART_SCALE;
            const RAMP_END: f32 = 4.82 * shared::map::ARAM_ART_SCALE;
            return if z.abs() <= self.max.y {
                let bridge = ((RAMP_END - x.abs()) / (RAMP_END - RAMP_START)).clamp(0.0, 1.0);
                0.035 + (0.205 - 0.035) * bridge
            } else {
                0.0
            };
        }
        0.0
    }

    /// Authoritative camp anchors shared by server and both visual modes.
    pub(crate) fn camp_centers(self) -> [Vec2; shared::jungle::CAMP_COUNT] {
        shared::jungle::camp_layout().map(|(point, _)| Vec2::from_array(point))
    }

    /// XZ anchors of the two raid-boss pits, the lower one first.
    pub(crate) fn boss_pit_centers(self) -> [Vec2; 2] {
        shared::jungle::BOSS_PITS.map(Vec2::from_array)
    }

    /// Jungle regions that receive 2D forest tiles: regions hosting a neutral
    /// camp or a boss pit remain open. The Verdant scene has authored clearings.
    pub(crate) fn decorative_jungle_block_centers(self) -> Vec<Vec2> {
        let camps = self.camp_centers();
        let pits = self.boss_pit_centers();
        self.jungle_block_centers()
            .into_iter()
            .filter(|center| {
                camps
                    .iter()
                    .chain(pits.iter())
                    .all(|anchor| center.distance(*anchor) > JUNGLE_BLOCK_CLEARANCE)
            })
            .collect()
    }
}

/// Layout authority shared by both presentation modes. The 3D scene is owned
/// by `Verdant3dPlugin`; the 2D tile world remains owned by `World2dPlugin`.
pub struct MapsPlugin;

impl Plugin for MapsPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<MapLayout>().add_systems(
            Update,
            sync_layout.before(crate::net::ClientNetPipeline::IngestSnapshot),
        );
    }
}

fn sync_layout(session: Option<Res<crate::net::ClientSession>>, mut layout: ResMut<MapLayout>) {
    let aram = session.is_some_and(|session| session.is_aram());
    if layout.is_aram() != aram {
        *layout = if aram {
            MapLayout::aram()
        } else {
            MapLayout::default()
        };
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const EPSILON: f32 = 0.0001;

    #[test]
    fn layout_is_square_and_symmetric() {
        let layout = MapLayout::default();
        let size = layout.size();
        assert!((size.x - size.y).abs() < EPSILON);
        assert!((layout.home_spawn.x + layout.away_spawn.x).abs() < EPSILON);
        assert!((layout.home_spawn.z + layout.away_spawn.z).abs() < EPSILON);
    }

    #[test]
    fn clamp_position_stays_in_bounds() {
        let layout = MapLayout::default();
        let clamped =
            layout.clamp_position(Vec3::new(layout.max.x + 10.0, 5.0, layout.min.y - 10.0));
        assert!(clamped.x <= layout.max.x + EPSILON);
        assert!(clamped.z >= layout.min.y - EPSILON);
        assert_eq!(clamped.y, 5.0);
    }

    #[test]
    fn terrain_height_covers_pad_top_and_spawn_points() {
        let layout = MapLayout::default();
        let home = layout.home_spawn;
        assert!((layout.terrain_height(home.x, home.z) - BASE_PAD_HEIGHT).abs() < EPSILON);
        for team in [Team::Green, Team::Blue] {
            let spawn = layout.team_spawn(team);
            assert!(
                (layout.terrain_height(spawn.x, spawn.z) - BASE_PAD_HEIGHT).abs() < EPSILON,
                "spawn point must be on the pad top"
            );
        }
    }

    #[test]
    fn terrain_height_ramp_descends_linearly_and_continuously() {
        let layout = MapLayout::default();
        let home = layout.home_spawn;
        let half = BASE_PAD_SIZE * 0.5;
        // Pad edge: still full height (C0-continuous with the top).
        assert!((layout.terrain_height(home.x + half, home.z) - BASE_PAD_HEIGHT).abs() < EPSILON);
        // Mid-ramp: half height.
        let mid = layout.terrain_height(home.x + half + PAD_RAMP_LENGTH * 0.5, home.z);
        assert!((mid - BASE_PAD_HEIGHT * 0.5).abs() < EPSILON);
        // Ramp end: ground level (C0-continuous with open ground).
        assert!(
            layout
                .terrain_height(home.x + half + PAD_RAMP_LENGTH, home.z)
                .abs()
                < EPSILON
        );
        // No step anywhere along the walk-off line.
        let mut previous = layout.terrain_height(home.x, home.z);
        let steps = 200;
        let total = half + PAD_RAMP_LENGTH + 2.0;
        for step in 1..=steps {
            let x = home.x + total * step as f32 / steps as f32;
            let current = layout.terrain_height(x, home.z);
            assert!(
                (current - previous).abs()
                    < BASE_PAD_HEIGHT * total / PAD_RAMP_LENGTH / steps as f32 + EPSILON,
                "terrain must not step discontinuously"
            );
            previous = current;
        }
    }

    #[test]
    fn terrain_height_corner_matches_overlapping_ramps() {
        let layout = MapLayout::default();
        let home = layout.home_spawn;
        let half = BASE_PAD_SIZE * 0.5;
        // 1.0 beyond the X edge, 3.0 beyond the Z edge: the X-side slab is
        // higher and its top is the walkable surface.
        let corner = layout.terrain_height(home.x + half + 1.0, home.z + half + 3.0);
        let expected = BASE_PAD_HEIGHT * (1.0 - 1.0 / PAD_RAMP_LENGTH);
        assert!((corner - expected).abs() < EPSILON);
        // Beyond the ramp reach diagonally: open ground.
        let beyond = layout.terrain_height(
            home.x + half + PAD_RAMP_LENGTH + 0.1,
            home.z + half + PAD_RAMP_LENGTH + 0.1,
        );
        assert!(beyond.abs() < EPSILON);
    }

    #[test]
    fn no_decorative_block_entombs_a_camp_or_boss() {
        let layout = MapLayout::default();
        let spawned = layout.decorative_jungle_block_centers();
        let anchors: Vec<Vec2> = layout
            .camp_centers()
            .into_iter()
            .chain(layout.boss_pit_centers())
            .collect();
        for anchor in &anchors {
            for block in &spawned {
                assert!(
                    block.distance(*anchor) > JUNGLE_BLOCK_CLEARANCE,
                    "block at {block:?} would entomb the creature at {anchor:?}"
                );
            }
        }
        // The remaining forest regions stay clear of every camp and boss pit.
        assert_eq!(spawned.len(), 8);
    }

    #[test]
    fn terrain_height_open_ground_is_flat() {
        let layout = MapLayout::default();
        assert_eq!(layout.terrain_height(0.0, 0.0), 0.0);
        let mid_lane = (layout.home_spawn + layout.away_spawn) * 0.5;
        assert_eq!(layout.terrain_height(mid_lane.x, mid_lane.z), 0.0);
    }
}

#[cfg(test)]
mod painted_ground_tests {
    use super::*;

    #[test]
    fn the_painted_arena_is_level_everywhere() {
        let layout = MapLayout::default();
        for at in [layout.home_spawn, layout.away_spawn, Vec3::ZERO] {
            assert_eq!(layout.terrain_height_3d(at.x, at.z), 0.0);
        }
    }
}
