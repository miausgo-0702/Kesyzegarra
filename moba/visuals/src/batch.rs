//! Every transient sprite of the battlefield in two draw calls. Systems push
//! quads each frame; the last system uploads them as two vertex-coloured meshes.
use bevy::{
    camera::visibility::NoFrustumCulling,
    light::{NotShadowCaster, NotShadowReceiver},
    mesh::{Indices, PrimitiveTopology},
    prelude::*,
};

/// Cells of `sprites.png`, four across and two down.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Tile {
    Contact,
    Cast,
    Glow,
    Streak,
    Ring,
    Cracks,
    Scorch,
    Rune,
}
impl Tile {
    pub fn uv(self, u: f32, v: f32) -> [f32; 2] {
        let i = self as u32;
        // Half a texel inside the cell: linear filtering must not bleed.
        let inset = |x: f32| x.clamp(0.0, 1.0).mul_add(0.988, 0.006);
        [
            (inset(u) + (i % 4) as f32) / 4.0,
            (inset(v) + (i / 4) as f32) / 2.0,
        ]
    }
}

#[derive(Default)]
pub struct Layer {
    positions: Vec<[f32; 3]>,
    uvs: Vec<[f32; 2]>,
    colors: Vec<[f32; 4]>,
}
impl Layer {
    /// Corners run around the quad; `uv` holds the matching tile coordinates.
    pub fn quad(
        &mut self,
        tile: Tile,
        corners: [Vec3; 4],
        uv: [[f32; 2]; 4],
        colors: [LinearRgba; 4],
    ) {
        for i in 0..4 {
            self.positions.push(corners[i].to_array());
            self.uvs.push(tile.uv(uv[i][0], uv[i][1]));
            self.colors.push(colors[i].to_f32_array());
        }
    }
    /// A centred sprite spanned by two half axes.
    pub fn sprite(&mut self, tile: Tile, center: Vec3, x: Vec3, y: Vec3, color: LinearRgba) {
        self.quad(
            tile,
            [
                center - x - y,
                center + x - y,
                center + x + y,
                center - x + y,
            ],
            [[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 1.0]],
            [color; 4],
        );
    }
    pub fn len(&self) -> usize {
        self.positions.len() / 4
    }
    pub fn is_empty(&self) -> bool {
        self.positions.is_empty()
    }
}

/// `ground` blends onto the terrain, `glow` adds light and feeds the bloom.
#[derive(Resource, Default)]
pub struct Batches {
    pub ground: Layer,
    pub glow: Layer,
}

#[derive(SystemSet, Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub struct EmitSprites;

#[derive(Resource)]
struct BatchMeshes([Handle<Mesh>; 2]);

pub(crate) fn plugin(app: &mut App) {
    app.init_resource::<Batches>()
        .add_systems(Startup, setup)
        .configure_sets(
            PostUpdate,
            EmitSprites
                .after(bevy::transform::TransformSystems::Propagate)
                .after(bevy::camera::visibility::VisibilitySystems::VisibilityPropagate),
        )
        .add_systems(PostUpdate, upload.after(EmitSprites));
}

fn empty() -> Mesh {
    let mut mesh = Mesh::new(PrimitiveTopology::TriangleList, default());
    fill(&mut mesh, &mut Layer::default());
    mesh
}

fn fill(mesh: &mut Mesh, layer: &mut Layer) {
    if layer.is_empty() {
        // A zero-sized vertex buffer is not valid on every driver.
        layer.quad(
            Tile::Contact,
            [Vec3::ZERO; 4],
            [[0.0; 2]; 4],
            [LinearRgba::NONE; 4],
        );
    }
    let quads = layer.len() as u32;
    let count = layer.positions.len();
    mesh.insert_attribute(
        Mesh::ATTRIBUTE_POSITION,
        std::mem::take(&mut layer.positions),
    );
    mesh.insert_attribute(Mesh::ATTRIBUTE_NORMAL, vec![[0.0, 1.0, 0.0]; count]);
    mesh.insert_attribute(Mesh::ATTRIBUTE_UV_0, std::mem::take(&mut layer.uvs));
    mesh.insert_attribute(Mesh::ATTRIBUTE_COLOR, std::mem::take(&mut layer.colors));
    mesh.insert_indices(Indices::U32(
        (0..quads)
            .flat_map(|q| [0, 2, 1, 0, 3, 2].map(|i| q * 4 + i))
            .collect(),
    ));
}

fn setup(
    mut commands: Commands,
    server: Res<AssetServer>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
) {
    let texture = server.load(crate::SPRITES);
    let handles =
        [(AlphaMode::Blend, -60.0), (AlphaMode::Add, 40.0)].map(|(alpha_mode, depth_bias)| {
            let mesh = meshes.add(empty());
            commands.spawn((
                Mesh3d(mesh.clone()),
                MeshMaterial3d(materials.add(StandardMaterial {
                    base_color_texture: Some(texture.clone()),
                    unlit: true,
                    fog_enabled: false,
                    double_sided: true,
                    cull_mode: None,
                    alpha_mode,
                    depth_bias,
                    ..default()
                })),
                NoFrustumCulling,
                NotShadowCaster,
                NotShadowReceiver,
                Pickable::IGNORE,
                Name::new("Battlefield sprites"),
            ));
            mesh
        });
    commands.insert_resource(BatchMeshes(handles));
}

fn upload(
    mut batches: ResMut<Batches>,
    handles: Option<Res<BatchMeshes>>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut was_empty: Local<[bool; 2]>,
) {
    let Some(handles) = handles else { return };
    let batches = &mut *batches;
    for (i, layer) in [&mut batches.ground, &mut batches.glow]
        .into_iter()
        .enumerate()
    {
        let idle = layer.is_empty();
        if idle && was_empty[i] {
            continue;
        }
        was_empty[i] = idle;
        if let Some(mut mesh) = meshes.get_mut(&handles.0[i]) {
            fill(&mut mesh, layer);
        }
    }
}
