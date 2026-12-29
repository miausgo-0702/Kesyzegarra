//! Image-based light from a painted HDR sky, prefiltered offline into a small
//! shared-exponent cube so no compute pass is needed on phones.
use bevy::{
    asset::RenderAssetUsages,
    image::{Image, ImageSampler, ImageSamplerDescriptor},
    light::EnvironmentMapLight,
    prelude::*,
    render::render_resource::{
        Extent3d, TextureDimension, TextureFormat, TextureUsages, TextureViewDescriptor,
        TextureViewDimension,
    },
};

const SKY: &[u8] = include_bytes!("../../client/assets/graphics/sky.rgb9e5");
const SIDE: u32 = 128;
const LEVELS: u32 = 6;
const DIFFUSE: u32 = 16;

/// Add to a 3D camera to light everything it sees from the sky.
#[derive(Component, Clone, Copy, Debug)]
pub struct SkyLight(pub f32);

#[derive(Resource)]
pub struct SkyMaps {
    pub specular: Handle<Image>,
    pub diffuse: Handle<Image>,
}

fn cube(side: u32, levels: u32, data: &[u8]) -> Image {
    let mut image = Image::new_uninit(
        Extent3d {
            width: side,
            height: side,
            depth_or_array_layers: 6,
        },
        TextureDimension::D2,
        TextureFormat::Rgb9e5Ufloat,
        RenderAssetUsages::RENDER_WORLD,
    );
    image.texture_descriptor.mip_level_count = levels;
    image.texture_descriptor.usage = TextureUsages::TEXTURE_BINDING | TextureUsages::COPY_DST;
    image.data = Some(data.to_vec());
    image.sampler = ImageSampler::Descriptor(ImageSamplerDescriptor::linear());
    image.texture_view_descriptor = Some(TextureViewDescriptor {
        dimension: Some(TextureViewDimension::Cube),
        ..default()
    });
    image
}

pub(crate) fn plugin(app: &mut App) {
    let specular = 6
        * (0..LEVELS)
            .map(|m| (SIDE >> m).pow(2) as usize * 4)
            .sum::<usize>();
    assert_eq!(SKY.len(), specular + (6 * DIFFUSE * DIFFUSE * 4) as usize);
    let mut images = app.world_mut().resource_mut::<Assets<Image>>();
    let maps = SkyMaps {
        specular: images.add(cube(SIDE, LEVELS, &SKY[..specular])),
        diffuse: images.add(cube(DIFFUSE, 1, &SKY[specular..])),
    };
    app.insert_resource(maps).add_systems(Update, apply);
}

fn apply(
    mut commands: Commands,
    maps: Res<SkyMaps>,
    cameras: Query<(Entity, &SkyLight), Changed<SkyLight>>,
) {
    for (entity, light) in &cameras {
        commands.entity(entity).try_insert(EnvironmentMapLight {
            diffuse_map: maps.diffuse.clone(),
            specular_map: maps.specular.clone(),
            intensity: light.0,
            ..default()
        });
    }
}
