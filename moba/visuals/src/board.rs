//! The painted battlefield: one hand-drawn picture lights and textures the whole
//! arena. Raised masses are projected from it along the camera's pitch, so the
//! drawing reads unchanged from the game view.
use bevy::{
    asset::{AssetLoader, LoadContext, RenderAssetUsages, embedded_asset, io::Reader},
    image::{ImageSampler, ImageSamplerDescriptor},
    light::{NotShadowCaster, NotShadowReceiver},
    prelude::*,
    render::{
        render_resource::{
            AsBindGroup, AstcBlock, AstcChannel, Extent3d, TextureDimension, TextureFormat,
            WgpuFeatures,
        },
        renderer::RenderDevice,
    },
    shader::ShaderRef,
};

/// Half the side of the square covered by the painting, in world metres.
pub const HALF_EXTENT: f32 = 966.0 / 8.94;
/// World X at the middle of the painting.
pub const CENTRE_X: f32 = 2.0 / 8.94;
/// Material name shared by every mesh cut from the painting.
pub const PAINTING: &str = "Battlefield / painting";

#[derive(Asset, AsBindGroup, Reflect, Clone, Debug)]
pub struct BoardMaterial {
    #[texture(0)]
    #[sampler(1)]
    painting: Handle<Image>,
    /// r: water, g: distance to the bank, b: outside the walls.
    #[texture(2)]
    #[sampler(3)]
    mask: Handle<Image>,
    #[texture(4)]
    #[sampler(5)]
    paint: Handle<Image>,
    /// Mirrored view, or a black pixel while planar reflections are off.
    #[texture(6)]
    pub reflection: Handle<Image>,
    /// x: ground, y: reflection strength.
    #[uniform(7)]
    pub params: Vec4,
}
impl Material for BoardMaterial {
    fn vertex_shader() -> ShaderRef {
        "embedded://grieta_visuals/board.wesl".into()
    }
    fn fragment_shader() -> ShaderRef {
        "embedded://grieta_visuals/board.wesl".into()
    }
    fn enable_prepass() -> bool {
        false
    }
    fn enable_shadows() -> bool {
        false
    }
}

#[derive(Resource)]
pub struct BoardMaterials {
    pub ground: Handle<BoardMaterial>,
    pub raised: Handle<BoardMaterial>,
}

/// Block-compressed picture with its whole mip chain, written by
/// `art/battlefield/pack.py`: magic, block side, size, levels, then the blocks.
#[derive(Default, TypePath)]
struct AstcLoader;
impl AssetLoader for AstcLoader {
    type Asset = Image;
    type Settings = ();
    type Error = std::io::Error;
    async fn load(
        &self,
        reader: &mut dyn Reader,
        _: &(),
        _: &mut LoadContext<'_>,
    ) -> Result<Image, Self::Error> {
        let mut bytes = Vec::new();
        reader.read_to_end(&mut bytes).await?;
        decode(bytes)
            .ok_or_else(|| std::io::Error::new(std::io::ErrorKind::InvalidData, "bad block image"))
    }
    fn extensions(&self) -> &[&str] {
        &["blocks"]
    }
}

fn decode(mut bytes: Vec<u8>) -> Option<Image> {
    let head: [u8; 16] = bytes.get(..16)?.try_into().ok()?;
    if &head[..4] != b"GEBK" {
        return None;
    }
    let word = |at: usize| u32::from_le_bytes([head[at], head[at + 1], head[at + 2], head[at + 3]]);
    let (side, size, levels) = (word(4), word(8), word(12));
    let block = match side {
        6 => AstcBlock::B6x6,
        8 => AstcBlock::B8x8,
        _ => return None,
    };
    // The GPU refuses a compressed picture that is not whole blocks wide.
    if !size.is_multiple_of(side) || !(1..=8192).contains(&size) || !(1..=14).contains(&levels) {
        return None;
    }
    let expected: usize = (0..levels)
        .map(|level| ((size >> level).max(1).div_ceil(side) as usize).pow(2) * 16)
        .sum();
    if bytes.len() != 16 + expected {
        return None;
    }
    bytes.drain(..16);
    let mut image = Image::new_uninit(
        Extent3d {
            width: size,
            height: size,
            depth_or_array_layers: 1,
        },
        TextureDimension::D2,
        TextureFormat::Astc {
            block,
            channel: AstcChannel::UnormSrgb,
        },
        RenderAssetUsages::RENDER_WORLD,
    );
    image.texture_descriptor.mip_level_count = levels;
    image.sampler = sampler();
    image.data = Some(bytes);
    Some(image)
}

fn sampler() -> ImageSampler {
    let mut sampler = ImageSamplerDescriptor::linear();
    sampler.anisotropy_clamp = 4;
    sampler.set_address_mode(bevy::image::ImageAddressMode::MirrorRepeat);
    ImageSampler::Descriptor(sampler)
}

pub(crate) fn plugin(app: &mut App) {
    embedded_asset!(app, "board.wesl");
    app.init_asset_loader::<AstcLoader>()
        .add_plugins(MaterialPlugin::<BoardMaterial>::default())
        .add_systems(Update, paint);
}

/// Phones read the compressed picture; other machines a smaller plain one.
fn picture(server: &AssetServer, device: &RenderDevice, name: &str) -> Handle<Image> {
    if device
        .features()
        .contains(WgpuFeatures::TEXTURE_COMPRESSION_ASTC)
    {
        return server.load(format!("battlefield/{name}.blocks"));
    }
    server
        .load_builder()
        .with_settings(|settings: &mut bevy::image::ImageLoaderSettings| {
            settings.sampler = sampler();
        })
        .load(format!("battlefield/{name}.webp"))
}

fn paint(
    mut commands: Commands,
    server: Res<AssetServer>,
    device: Option<Res<RenderDevice>>,
    ready: Option<Res<BoardMaterials>>,
    mut materials: ResMut<Assets<BoardMaterial>>,
    fresh: Query<(Entity, &bevy::gltf::GltfMaterialName), Added<bevy::gltf::GltfMaterialName>>,
) {
    let Some(device) = device else { return };
    let Some(ready) = ready else {
        let mut make = |name: &str, ground: f32| {
            materials.add(BoardMaterial {
                painting: picture(&server, &device, name),
                mask: crate::load_raw(&server, "battlefield/mask.png", false),
                paint: crate::load_raw(&server, crate::PAINT, true),
                reflection: server.load("graphics/black.png"),
                params: Vec4::new(ground, 0.0, 0.0, 0.0),
            })
        };
        let (ground, raised) = (make("ground", 1.0), make("raised", 0.0));
        commands.insert_resource(BoardMaterials { ground, raised });
        return;
    };
    for (entity, name) in &fresh {
        if name.0 == PAINTING {
            commands
                .entity(entity)
                .try_remove::<MeshMaterial3d<StandardMaterial>>()
                .try_insert((
                    MeshMaterial3d(ready.raised.clone()),
                    NotShadowCaster,
                    NotShadowReceiver,
                ));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn packed(side: u32, size: u32, levels: u32) -> Vec<u8> {
        let mut bytes = b"GEBK".to_vec();
        for word in [side, size, levels] {
            bytes.extend(word.to_le_bytes());
        }
        for level in 0..levels {
            let blocks = (size >> level).max(1).div_ceil(side) as usize;
            bytes.extend(std::iter::repeat_n(0, blocks * blocks * 16));
        }
        bytes
    }

    #[test]
    fn block_images_need_an_exact_mip_chain() {
        let image = decode(packed(8, 64, 7)).expect("valid image");
        assert_eq!(image.texture_descriptor.mip_level_count, 7);
        assert_eq!(image.width(), 64);
        let mut short = packed(8, 64, 7);
        short.pop();
        assert!(decode(short).is_none());
        assert!(decode(packed(5, 64, 1)).is_none());
        assert!(decode(b"PNG".to_vec()).is_none());
        assert!(decode(packed(6, 64, 7)).is_none());
    }

    #[test]
    fn the_shipped_block_images_load() {
        for name in ["ground", "raised"] {
            let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../client/assets/battlefield/");
            let bytes = std::fs::read(format!("{path}{name}.blocks")).expect("shipped");
            assert!(decode(bytes).is_some(), "{name}");
        }
    }
}
