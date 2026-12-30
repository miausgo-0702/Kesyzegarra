//! Ordinary jungle camp anchors shared by simulation and map presentation.
//! Each pair has the same creature and rewards under a half-turn of the map.
use crate::{HeroClass, navigation::Point};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum JungleCampKind {
    Skirmisher,
    Bruiser,
    Spitter,
}

pub const CAMP_COUNT: usize = 10;

/// The painting's stone markers. Stable order is also the minimap camp slots.
pub fn camp_layout() -> [(Point, JungleCampKind); CAMP_COUNT] {
    use JungleCampKind::*;
    [
        ([14.32, -65.88], Skirmisher),
        ([-14.32, 65.88], Skirmisher),
        ([7.27, -47.32], Bruiser),
        ([-7.27, 47.32], Bruiser),
        ([-9.73, -45.86], Spitter),
        ([9.73, 45.86], Spitter),
        ([43.06, -6.04], Bruiser),
        ([-43.06, 6.04], Bruiser),
        ([63.20, -14.88], Spitter),
        ([-63.20, 14.88], Spitter),
    ]
}

/// The two walled river pools: the stone colossus below the middle road as the
/// camera sees it, the ember dragon above it.
pub const BOSS_PITS: [Point; 2] = [[-38.26, 33.11], [38.26, -33.11]];

/// Warden passive "Forest Tracker": damage multiplier against jungle camps.
pub const WARDEN_CAMP_DAMAGE_MULTIPLIER: f32 = 1.35;
/// Bosses are team objectives, so the jungler only gets a small edge there.
pub const WARDEN_BOSS_DAMAGE_MULTIPLIER: f32 = 1.15;
/// Extra gold a Warden earns per ordinary camp kill.
pub const WARDEN_CAMP_GOLD_MULTIPLIER: f32 = 1.4;

/// Outgoing damage multiplier for a hero hitting a neutral monster.
pub fn neutral_damage_multiplier(class: HeroClass, boss: bool) -> f32 {
    match (class, boss) {
        (HeroClass::Warden, false) => WARDEN_CAMP_DAMAGE_MULTIPLIER,
        (HeroClass::Warden, true) => WARDEN_BOSS_DAMAGE_MULTIPLIER,
        _ => 1.0,
    }
}

/// Gold and XP a hero of `class` earns for the final blow on a neutral.
/// All heroes receive the same camp XP.
/// Boss rewards stay flat: their value is the team buff.
pub fn neutral_kill_rewards(class: HeroClass, boss: bool, gold: u32, xp: u32) -> (u32, u32) {
    if class != HeroClass::Warden || boss {
        return (gold, xp);
    }
    (
        (gold as f32 * WARDEN_CAMP_GOLD_MULTIPLIER).round() as u32,
        xp,
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::navigation::world_navigation;

    #[test]
    fn warden_farms_camps_faster_and_earns_extra_gold_with_standard_xp() {
        for class in HeroClass::ALL {
            let (camp_damage, boss_damage, camp_gold) = if class == HeroClass::Warden {
                (1.35, 1.15, 73)
            } else {
                (1.0, 1.0, 52)
            };
            assert_eq!(neutral_damage_multiplier(class, false), camp_damage);
            assert_eq!(neutral_damage_multiplier(class, true), boss_damage);
            assert_eq!(neutral_kill_rewards(class, false, 52, 85), (camp_gold, 85));
            assert_eq!(neutral_kill_rewards(class, true, 150, 200), (150, 200));
        }
    }

    #[test]
    fn boss_pits_mirror_each_other_and_open_to_the_river() {
        let nav = world_navigation();
        assert_eq!(BOSS_PITS[0], BOSS_PITS[1].map(|v| -v));
        for pit in BOSS_PITS {
            assert!(nav.point_clear_with_radius(pit, 4.5));
            for base in [[-66.0, -66.0], [66.0, 66.0]] {
                let route = nav.plan_route(base, pit, &[]).expect("pit route");
                let end = route.last().copied().unwrap_or(base);
                assert!((end[0] - pit[0]).hypot(end[1] - pit[1]) < 0.1);
            }
        }
    }

    #[test]
    fn mirrored_camps_have_equal_types_and_reachable_clear_fighting_space() {
        let nav = world_navigation();
        let camps = camp_layout();
        for pair in camps.chunks_exact(2) {
            assert_eq!(pair[0].1, pair[1].1);
            assert_eq!(pair[0].0, pair[1].0.map(|v| -v));
        }
        for (point, _) in camps {
            assert!(nav.point_clear(point));
            // A fighting ring is unobstructed, with physical hero clearance: the
            // smallest drawn enclosure leaves about two metres round its marker.
            for step in 0..16 {
                let angle = step as f32 * std::f32::consts::TAU / 16.0;
                let rim = [point[0] + 1.4 * angle.cos(), point[1] + 1.4 * angle.sin()];
                assert!(nav.segment_clear(point, rim), "blocked camp ring {point:?}");
            }
            for base in [[-66.0, -66.0], [66.0, 66.0]] {
                let route = nav.plan_route(base, point, &[]).expect("camp route");
                let end = route.last().copied().unwrap_or(base);
                assert!((end[0] - point[0]).hypot(end[1] - point[1]) < 0.1);
            }
        }
    }
}
