//! One player-facing choice that decides what every other module renders.
use bevy::prelude::*;
use serde::{Deserialize, Serialize};

#[derive(
    Resource, Debug, Clone, Copy, Default, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize,
)]
#[serde(rename_all = "snake_case")]
pub enum GraphicsQuality {
    Low,
    /// Default everywhere: painted scenery, baked light, outlines, rim light,
    /// cloth, decals, trails and bloom. Dynamic shadows stay blob shadows.
    #[default]
    Medium,
    /// Real-time soft shadows for actors and planar river reflections.
    High,
    /// Adds motion blur and denser ambience for strong GPUs.
    Ultra,
}

impl GraphicsQuality {
    pub const ALL: [Self; 4] = [Self::Low, Self::Medium, Self::High, Self::Ultra];

    /// Real shadow maps. Static scenery is baked, so only actors are drawn.
    pub fn shadow_maps(self) -> bool {
        self >= Self::High
    }
    pub fn planar_reflection(self) -> bool {
        self >= Self::High
    }
    pub fn motion_blur(self) -> bool {
        self >= Self::Ultra
    }
    pub fn rim_light(self) -> bool {
        self >= Self::Medium
    }
    pub fn cloth(self) -> bool {
        self >= Self::Medium
    }
    pub fn light_shafts(self) -> bool {
        self >= Self::Medium
    }
    pub fn antialiasing(self) -> bool {
        self >= Self::Medium
    }
    pub fn motes(self) -> u32 {
        [0, 160, 260, 420][self as usize]
    }
    pub fn shadow_map_size(self) -> usize {
        if self >= Self::Ultra { 2048 } else { 1024 }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn expensive_passes_never_run_on_the_default_level() {
        let default = GraphicsQuality::default();
        assert!(!default.shadow_maps() && !default.planar_reflection() && !default.motion_blur());
        assert!(default.rim_light() && default.cloth());
        for pair in GraphicsQuality::ALL.windows(2) {
            assert!(pair[0].motes() <= pair[1].motes());
        }
    }
}
