//! Bounded healing butterfly locations and their authoritative replicated state.
use crate::navigation::Point;
use serde::{Deserialize, Serialize};

pub const FOREST_PICKUP_COUNT: usize = 10;
pub const PICKUP_RADIUS: f32 = 1.5;
pub const HEAL_FRACTION: f32 = 0.05;
pub const RESPAWN_SECS: f32 = 30.0;

/// Clearings on the arena painting: the river, its foot by the middle road, a
/// side road and the forest paths. Adjacent entries mirror each other; stable
/// ids are their index plus one.
pub fn pickup_layout() -> [Point; FOREST_PICKUP_COUNT] {
    [
        [29.98, -45.41],
        [-29.98, 45.41],
        [10.40, -9.62],
        [-10.40, 9.62],
        [28.30, -74.50],
        [-28.30, 74.50],
        [22.15, -51.57],
        [-22.15, 51.57],
        [35.12, 8.28],
        [-35.12, -8.28],
    ]
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ForestPickupState {
    pub id: u64,
    pub position: Point,
    pub available: bool,
    /// Latest receipt survives packet loss. Consumers seed their high-water
    /// marks on initial snapshot and deduplicate within the snapshot epoch/round.
    pub collection_sequence: u64,
    pub last_collector_id: Option<u64>,
    pub healed_amount: f32,
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::navigation::world_navigation;

    #[test]
    fn forest_pickups_are_symmetric_finite_reachable_clearings() {
        let nav = world_navigation();
        let anchors = pickup_layout();
        for pair in anchors.chunks_exact(2) {
            assert_eq!(pair[0], pair[1].map(|value| -value));
        }
        let map = crate::map::geometry();
        let camps = crate::jungle::camp_layout();
        for anchor in anchors {
            assert!(anchor.into_iter().all(f32::is_finite));
            assert!(nav.point_clear_with_radius(anchor, PICKUP_RADIUS + 0.65));
            assert!(
                camps
                    .iter()
                    .all(|(camp, _)| (anchor[0] - camp[0]).hypot(anchor[1] - camp[1])
                        > 3.0
                            + PICKUP_RADIUS
                            + crate::navigation::HERO_RADIUS
                            + crate::navigation::PLANNING_CLEARANCE)
            );
            for base in [map.home, map.away] {
                let route = nav.plan_route(base, anchor, &[]).expect("pickup route");
                let end = route.last().copied().unwrap_or(base);
                assert!((end[0] - anchor[0]).hypot(end[1] - anchor[1]) < 0.1);
            }
        }
    }
}
