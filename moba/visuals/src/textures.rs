//! Load-time texture preparation. PNG and JPEG carry no mip levels, which
//! makes distant surfaces shimmer and wastes phone memory bandwidth.
use bevy::{
    image::{ImageAddressMode, ImageFilterMode, ImageSampler, ImageSamplerDescriptor},
    platform::collections::HashSet,
    prelude::*,
    render::render_resource::{TextureDimension, TextureFormat},
    tasks::{AsyncComputeTaskPool, Task, block_on, futures_lite::future},
};

/// Box-filter a chain in linear light. Alpha weights the colour, so cut-out
/// edges do not pull in the colour of invisible texels.
pub fn mip_chain(width: u32, height: u32, base: &[u8], srgb: bool) -> (Vec<u8>, u32) {
    let decode: Vec<f32> = (0..256)
        .map(|i| {
            let x = i as f32 / 255.0;
            if srgb { x.powf(2.2) } else { x }
        })
        .collect();
    let levels = 32 - width.max(height).leading_zeros();
    let mut data = base.to_vec();
    data.reserve(base.len() / 3 + 64);
    let (mut w, mut h, mut start) = (width as usize, height as usize, 0usize);
    for _ in 1..levels {
        let (nw, nh) = ((w / 2).max(1), (h / 2).max(1));
        let next = data.len();
        for y in 0..nh {
            for x in 0..nw {
                let mut sum = [0.0f32; 4];
                let mut plain = [0.0f32; 3];
                for (dx, dy) in [(0, 0), (1, 0), (0, 1), (1, 1)] {
                    let sx = (x * 2 + dx).min(w - 1);
                    let sy = (y * 2 + dy).min(h - 1);
                    let at = start + (sy * w + sx) * 4;
                    let alpha = f32::from(data[at + 3]) / 255.0;
                    for c in 0..3 {
                        let value = decode[data[at + c] as usize];
                        sum[c] += value * alpha;
                        plain[c] += value;
                    }
                    sum[3] += alpha;
                }
                for c in 0..3 {
                    let value = if sum[3] > 0.001 {
                        sum[c] / sum[3]
                    } else {
                        plain[c] / 4.0
                    };
                    let value = if srgb { value.powf(1.0 / 2.2) } else { value };
                    data.push((value * 255.0 + 0.5) as u8);
                }
                data.push((sum[3] / 4.0 * 255.0 + 0.5) as u8);
            }
        }
        start = next;
        (w, h) = (nw, nh);
    }
    (data, levels)
}

#[derive(Resource, Default)]
struct Mipmaps {
    seen: HashSet<AssetId<Image>>,
    tasks: Vec<(AssetId<Image>, Task<(Vec<u8>, u32)>)>,
}

pub(crate) fn plugin(app: &mut App) {
    app.init_resource::<Mipmaps>()
        .add_systems(Update, (request, finish).chain());
}

fn request(
    mut mips: ResMut<Mipmaps>,
    images: Res<Assets<Image>>,
    server: Res<AssetServer>,
    materials: Res<Assets<StandardMaterial>>,
    mut changed: MessageReader<AssetEvent<StandardMaterial>>,
    mut loaded: MessageReader<AssetEvent<Image>>,
) {
    let mut wanted: Vec<AssetId<Image>> = Vec::new();
    for event in changed.read() {
        if let AssetEvent::LoadedWithDependencies { id } | AssetEvent::Added { id } = event
            && let Some(m) = materials.get(*id)
        {
            wanted.extend(
                [
                    &m.base_color_texture,
                    &m.normal_map_texture,
                    &m.metallic_roughness_texture,
                    &m.emissive_texture,
                    &m.occlusion_texture,
                ]
                .into_iter()
                .flatten()
                .map(|h| h.id()),
            );
        }
    }
    for event in loaded.read() {
        if let AssetEvent::Added { id } = event
            && server.get_path(*id).is_some_and(|path| {
                path.path().starts_with("graphics") && !path.path().ends_with("sprites.png")
            })
        {
            wanted.push(*id);
        }
    }
    for id in wanted {
        let Some(image) = images.get(id) else {
            continue;
        };
        let format = image.texture_descriptor.format;
        let size = image.texture_descriptor.size;
        if !matches!(
            format,
            TextureFormat::Rgba8UnormSrgb | TextureFormat::Rgba8Unorm
        ) || image.texture_descriptor.mip_level_count != 1
            || image.texture_descriptor.dimension != TextureDimension::D2
            || size.depth_or_array_layers != 1
            || size.width.max(size.height) < 8
            || !mips.seen.insert(id)
        {
            continue;
        }
        let Some(data) = image.data.clone() else {
            continue;
        };
        let srgb = format == TextureFormat::Rgba8UnormSrgb;
        let task = AsyncComputeTaskPool::get()
            .spawn(async move { mip_chain(size.width, size.height, &data, srgb) });
        mips.tasks.push((id, task));
    }
}

fn finish(mut mips: ResMut<Mipmaps>, mut images: ResMut<Assets<Image>>, server: Res<AssetServer>) {
    mips.tasks.retain_mut(|(id, task)| {
        let Some((data, levels)) = block_on(future::poll_once(task)) else {
            return true;
        };
        if let Some(mut image) = images.get_mut(*id) {
            image.data = Some(data);
            image.texture_descriptor.mip_level_count = levels;
            let tiling = server.get_path(*id).is_some_and(|path| {
                path.path()
                    .file_name()
                    .is_some_and(|name| name.to_string_lossy().starts_with("paint"))
            });
            let mut sampler = match &image.sampler {
                ImageSampler::Descriptor(descriptor) => descriptor.clone(),
                ImageSampler::Default => ImageSamplerDescriptor::linear(),
            };
            if tiling {
                sampler.set_address_mode(ImageAddressMode::Repeat);
            }
            sampler.mag_filter = ImageFilterMode::Linear;
            sampler.min_filter = ImageFilterMode::Linear;
            sampler.mipmap_filter = ImageFilterMode::Linear;
            sampler.anisotropy_clamp = 4;
            image.sampler = ImageSampler::Descriptor(sampler);
        }
        false
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn chain_reaches_one_texel_and_keeps_flat_colour() {
        let base = [200u8, 100, 50, 255].repeat(16 * 8);
        let (data, levels) = mip_chain(16, 8, &base, true);
        assert_eq!(levels, 5);
        assert_eq!(data.len(), 4 * (128 + 32 + 8 + 2 + 1));
        for texel in data.chunks(4) {
            for (a, b) in texel.iter().zip([200u8, 100, 50, 255]) {
                assert!(a.abs_diff(b) <= 1);
            }
        }
    }
}
