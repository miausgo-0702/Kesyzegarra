//! Painted, bake-lit materials for the static battlefield.
use bevy::{
    asset::embedded_asset,
    light::NotShadowCaster,
    pbr::{ExtendedMaterial, MaterialExtension},
    prelude::*,
    render::render_resource::{AsBindGroup, ShaderType},
    shader::ShaderRef,
};
use std::collections::HashMap;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Arena {
    Verdant,
    Aram,
}
impl Arena {
    /// Half the side of the square covered by the baked map, in world metres.
    pub fn half_extent(self) -> f32 {
        match self {
            Self::Verdant => 90.0,
            Self::Aram => 80.0,
        }
    }
    pub fn bake(self) -> &'static str {
        match self {
            Self::Verdant => "graphics/verdant_bake.png",
            Self::Aram => "graphics/aram_bake.png",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Surface {
    Ground,
    Stone,
    Wood,
    Foliage,
    /// Metal, glass and beacons keep their authored look but take the bake.
    Plain,
}
impl Surface {
    pub fn from_material(name: &str, planted: bool) -> Self {
        let name = name.to_ascii_lowercase();
        let has = |words: &[&str]| words.iter().any(|word| name.contains(word));
        if has(&["canopy", "leaves", "leaf", "flower", "fern"])
            || (planted && name.contains("moss"))
        {
            Self::Foliage
        } else if has(&[
            "brass", "iron", "glass", "beacon", "glow", "crystal", "water",
        ]) {
            Self::Plain
        } else if has(&["wood", "timber", "bark"]) {
            Self::Wood
        } else if has(&["meadow", "moss", "earth", "clay", "gravel", "grass", "soil"]) {
            Self::Ground
        } else {
            Self::Stone
        }
    }
}

/// Request: convert this mesh's StandardMaterial once its asset is loaded.
#[derive(Component, Clone, Copy, Debug)]
pub struct PaintScenery {
    pub arena: Arena,
    pub surface: Surface,
}

#[derive(Clone, Copy, ShaderType, Debug, Reflect)]
pub struct PaintedParams {
    half_extent: Vec2,
    sun: f32,
    sky: f32,
    saturation: f32,
    wind: f32,
    leaf: f32,
    scale: f32,
    paint: f32,
    crack: f32,
    relief: f32,
    cloud: f32,
}

#[derive(Asset, AsBindGroup, Reflect, Clone, Debug)]
pub struct Painted {
    #[uniform(100)]
    params: PaintedParams,
    #[texture(101)]
    #[sampler(102)]
    bake: Handle<Image>,
    #[texture(103)]
    #[sampler(104)]
    paint: Handle<Image>,
    #[texture(105)]
    relief: Handle<Image>,
}
impl MaterialExtension for Painted {
    fn vertex_shader() -> ShaderRef {
        "embedded://grieta_visuals/scenery.wesl".into()
    }
    fn fragment_shader() -> ShaderRef {
        "embedded://grieta_visuals/scenery.wesl".into()
    }
    // Baked already. Leaving it out of the prepass also keeps the arena sharp
    // when the camera pans with motion blur enabled.
    fn enable_prepass() -> bool {
        false
    }
    fn enable_shadows() -> bool {
        false
    }
}
pub type PaintedMaterial = ExtendedMaterial<StandardMaterial, Painted>;

fn params(arena: Arena, surface: Surface) -> PaintedParams {
    // saturation, wind, leaf, scale, paint, crack, relief
    let (saturation, wind, leaf, scale, paint, crack, relief) = match surface {
        Surface::Ground => (0.74, 0.0, 0.0, 0.13, 0.62, 0.0, 0.30),
        Surface::Stone => (0.72, 0.0, 0.0, 0.17, 0.46, 0.34, 0.34),
        Surface::Wood => (0.84, 0.0, 0.0, 0.34, 0.52, 0.10, 0.34),
        Surface::Foliage => (0.86, 0.075, 1.0, 0.33, 0.52, 0.0, 0.24),
        Surface::Plain => (1.0, 0.0, 0.0, 0.3, 0.0, 0.0, 0.0),
    };
    PaintedParams {
        half_extent: Vec2::splat(arena.half_extent()),
        sun: 1.0,
        sky: 0.92,
        saturation,
        wind,
        leaf,
        scale,
        paint,
        crack,
        relief,
        cloud: 0.42,
    }
}

type MaterialKey = (AssetId<StandardMaterial>, Arena, Surface);
#[derive(Resource, Default)]
struct PaintCache(HashMap<MaterialKey, Handle<PaintedMaterial>>);

pub(crate) fn plugin(app: &mut App) {
    embedded_asset!(app, "scenery.wesl");
    app.add_plugins(MaterialPlugin::<PaintedMaterial>::default())
        .init_resource::<PaintCache>()
        .add_systems(PostUpdate, paint);
}

fn paint(
    mut commands: Commands,
    server: Res<AssetServer>,
    mut cache: ResMut<PaintCache>,
    sources: Res<Assets<StandardMaterial>>,
    mut painted: ResMut<Assets<PaintedMaterial>>,
    requests: Query<(Entity, &PaintScenery, &MeshMaterial3d<StandardMaterial>)>,
) {
    for (entity, request, material) in &requests {
        let Some(base) = sources.get(&material.0) else {
            continue;
        };
        let key = (material.0.id(), request.arena, request.surface);
        let handle = cache.0.entry(key).or_insert_with(|| {
            let mut base = base.clone();
            base.opaque_render_method = bevy::material::OpaqueRendererMethod::Forward;
            painted.add(PaintedMaterial {
                base,
                extension: Painted {
                    params: params(request.arena, request.surface),
                    bake: crate::load_raw(&server, request.arena.bake(), false),
                    paint: crate::load_raw(&server, crate::PAINT, true),
                    relief: crate::load_raw(&server, crate::RELIEF, true),
                },
            })
        });
        commands
            .entity(entity)
            .try_remove::<(MeshMaterial3d<StandardMaterial>, PaintScenery)>()
            .try_insert((MeshMaterial3d(handle.clone()), NotShadowCaster));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn authored_material_names_map_to_the_intended_surface() {
        for (name, planted, surface) in [
            ("VC / moss meadow", false, Surface::Ground),
            ("VC / moss meadow", true, Surface::Foliage),
            ("VC / jade canopy", false, Surface::Foliage),
            ("Verdant / sandstone lane", false, Surface::Stone),
            ("Verdant / weathered bridge timber", false, Surface::Wood),
            ("VC / warm heartwood", true, Surface::Wood),
            ("VC / azure beacon", false, Surface::Plain),
        ] {
            assert_eq!(Surface::from_material(name, planted), surface, "{name}");
        }
    }
}
