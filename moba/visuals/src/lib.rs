//! Stylised battlefield rendering, independent of gameplay and networking.
//! The client tags entities with this crate's components; nothing here can
//! change simulation state.
pub mod ambience;
pub mod batch;
pub mod board;
pub mod champion;
pub mod cloth;
pub mod decals;
pub mod environment;
mod held_pose;
pub mod quality;
pub mod ribbon;
pub mod scenery;
pub mod shadows;
pub mod textures;

use bevy::prelude::*;
pub use quality::GraphicsQuality;

pub(crate) const PAINT: &str = "graphics/paint.png";
/// Vector data: the loader must not decode it as sRGB colour.
pub(crate) const RELIEF: &str = "graphics/paint_normal.png";
pub(crate) const SPRITES: &str = "graphics/sprites.png";

pub struct VisualsPlugin;
impl Plugin for VisualsPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<GraphicsQuality>().add_plugins((
            batch::plugin,
            textures::plugin,
            environment::plugin,
            scenery::plugin,
            board::plugin,
            champion::plugin,
            shadows::plugin,
            held_pose::plugin,
            cloth::plugin,
            decals::plugin,
            ribbon::plugin,
            ambience::plugin,
        ));
    }
}

/// Load a mask or vector map: raw values, repeating.
pub fn load_raw(server: &AssetServer, path: &'static str, tile: bool) -> Handle<Image> {
    use bevy::image::{
        ImageAddressMode, ImageLoaderSettings, ImageSampler, ImageSamplerDescriptor,
    };
    server
        .load_builder()
        .with_settings(move |settings: &mut ImageLoaderSettings| {
            settings.is_srgb = false;
            let mut sampler = ImageSamplerDescriptor::linear();
            if tile {
                sampler.set_address_mode(ImageAddressMode::Repeat);
            }
            settings.sampler = ImageSampler::Descriptor(sampler);
        })
        .load(path)
}
