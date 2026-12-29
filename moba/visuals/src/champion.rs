//! Contours and rim light for skinned actors. The authored StandardMaterial is
//! never replaced: two extra primitives share its mesh, joints and pose.
use crate::quality::GraphicsQuality;
use bevy::{
    asset::embedded_asset,
    light::{NotShadowCaster, NotShadowReceiver},
    mesh::{MeshTag, MeshVertexBufferLayoutRef, skinning::SkinnedMesh},
    pbr::{MaterialPipeline, MaterialPipelineKey},
    prelude::*,
    render::render_resource::{
        AsBindGroup, Face, RenderPipelineDescriptor, ShaderType, SpecializedMeshPipelineError,
    },
    shader::ShaderRef,
};

/// Put on an actor root; colours apply to every mesh loaded beneath it.
#[derive(Component, Clone, Copy, Debug, PartialEq)]
pub struct ActorShading {
    pub outline: Color,
    pub rim: Color,
    /// Heroes get the wide contour, minions and camps the thin one.
    pub hero: bool,
}

#[derive(Clone, Copy, ShaderType, Debug)]
pub struct OutlineParams {
    width: f32,
    glow: f32,
    /// Metres the hull sits behind the body.
    sink: f32,
    pad: f32,
}
#[derive(Asset, TypePath, AsBindGroup, Clone, Debug)]
pub struct OutlineMaterial {
    #[uniform(0)]
    params: OutlineParams,
}
impl Material for OutlineMaterial {
    fn vertex_shader() -> ShaderRef {
        "embedded://grieta_visuals/outline.wesl".into()
    }
    fn fragment_shader() -> ShaderRef {
        "embedded://grieta_visuals/outline.wesl".into()
    }
    fn enable_prepass() -> bool {
        false
    }
    fn enable_shadows() -> bool {
        false
    }
    fn specialize(
        _: &MaterialPipeline,
        descriptor: &mut RenderPipelineDescriptor,
        _: &MeshVertexBufferLayoutRef,
        _: MaterialPipelineKey<Self>,
    ) -> Result<(), SpecializedMeshPipelineError> {
        descriptor.primitive.cull_mode = Some(Face::Front);
        Ok(())
    }
}

#[derive(Clone, Copy, ShaderType, Debug)]
pub struct RimParams {
    strength: f32,
    power: f32,
    scatter: f32,
    pad: f32,
}
#[derive(Asset, TypePath, AsBindGroup, Clone, Debug)]
pub struct RimMaterial {
    #[uniform(0)]
    params: RimParams,
}
impl Material for RimMaterial {
    fn fragment_shader() -> ShaderRef {
        "embedded://grieta_visuals/rim.wesl".into()
    }
    fn alpha_mode(&self) -> AlphaMode {
        AlphaMode::Add
    }
    fn depth_bias(&self) -> f32 {
        1.0
    }
    fn enable_prepass() -> bool {
        false
    }
    fn enable_shadows() -> bool {
        false
    }
}

#[derive(Resource)]
struct Shells {
    hero: Handle<OutlineMaterial>,
    minor: Handle<OutlineMaterial>,
    rim: Handle<RimMaterial>,
}

/// Marks the generated primitives so other systems can ignore them.
#[derive(Component, Clone, Copy, Debug, PartialEq, Eq)]
pub enum ActorShell {
    Outline,
    Rim,
}
/// On a source mesh that already owns its shells; remembers the root's look.
#[derive(Component)]
struct Shelled(ActorShading, [Option<Entity>; 2]);

pub(crate) fn plugin(app: &mut App) {
    embedded_asset!(app, "outline.wesl");
    embedded_asset!(app, "rim.wesl");
    app.add_plugins((
        MaterialPlugin::<OutlineMaterial>::default(),
        MaterialPlugin::<RimMaterial>::default(),
    ))
    .add_systems(Startup, setup)
    .add_systems(Update, (attach, follow, sweep).chain());
}

fn setup(
    mut commands: Commands,
    mut outlines: ResMut<Assets<OutlineMaterial>>,
    mut rims: ResMut<Assets<RimMaterial>>,
) {
    let mut outline = |width, glow| {
        outlines.add(OutlineMaterial {
            params: OutlineParams {
                width,
                glow,
                sink: 0.28,
                pad: 0.0,
            },
        })
    };
    commands.insert_resource(Shells {
        hero: outline(1.7, 1.15),
        minor: outline(0.95, 0.75),
        rim: rims.add(RimMaterial {
            params: RimParams {
                strength: 0.80,
                power: 2.6,
                scatter: 0.13,
                pad: 0.0,
            },
        }),
    });
}

fn tag(color: Color) -> MeshTag {
    // Gamma 2 keeps dark contour colours precise in eight bits.
    let c = color.to_linear();
    let q = |x: f32| (x.clamp(0.0, 1.0).sqrt() * 255.0).round() as u32;
    MeshTag::new(q(c.red) | q(c.green) << 8 | q(c.blue) << 16)
}

fn attach(
    mut commands: Commands,
    quality: Res<GraphicsQuality>,
    shells: Option<Res<Shells>>,
    roots: Query<(Entity, &ActorShading)>,
    children: Query<&Children>,
    sources: Query<
        (
            &Mesh3d,
            Option<&SkinnedMesh>,
            &MeshMaterial3d<StandardMaterial>,
        ),
        (Without<Shelled>, Without<ActorShell>),
    >,
    materials: Res<Assets<StandardMaterial>>,
) {
    let Some(shells) = shells else { return };
    for (root, look) in &roots {
        for entity in children.iter_descendants(root) {
            let Ok((mesh, skin, material)) = sources.get(entity) else {
                continue;
            };
            // Flat status rings, glows and labels are translucent or unlit.
            let Some(material) = materials.get(&material.0) else {
                continue;
            };
            if material.unlit
                || !matches!(material.alpha_mode, AlphaMode::Opaque | AlphaMode::Mask(_))
            {
                continue;
            }
            let mut spawn = |kind, color| {
                let mut shell = commands.spawn((
                    kind,
                    Mesh3d(mesh.0.clone()),
                    tag(color),
                    Transform::IDENTITY,
                    NotShadowCaster,
                    NotShadowReceiver,
                    Pickable::IGNORE,
                    ChildOf(entity),
                    Name::new("Actor shell"),
                ));
                if let Some(skin) = skin {
                    shell.insert(skin.clone());
                }
                match kind {
                    ActorShell::Outline => shell.insert(MeshMaterial3d(
                        if look.hero {
                            &shells.hero
                        } else {
                            &shells.minor
                        }
                        .clone(),
                    )),
                    ActorShell::Rim => shell.insert(MeshMaterial3d(shells.rim.clone())),
                };
                shell.id()
            };
            let outline = Some(spawn(ActorShell::Outline, look.outline));
            let rim = quality
                .rim_light()
                .then(|| spawn(ActorShell::Rim, look.rim));
            commands
                .entity(entity)
                .try_insert(Shelled(*look, [outline, rim]));
        }
    }
}

/// A body can vanish between the query and the spawn; do not leave its shells.
fn sweep(mut commands: Commands, orphans: Query<Entity, (With<ActorShell>, Without<ChildOf>)>) {
    for entity in &orphans {
        commands.entity(entity).try_despawn();
    }
}

/// Recolour after a team change, drop shells with a quality change, and hide
/// them while stealth swaps the body for a translucent material.
fn follow(
    mut commands: Commands,
    quality: Res<GraphicsQuality>,
    roots: Query<&ActorShading>,
    parents: Query<&ChildOf>,
    mut bodies: Query<(
        Entity,
        &mut Shelled,
        &MeshMaterial3d<StandardMaterial>,
        &Mesh3d,
    )>,
    mut shells: Query<
        (&mut MeshTag, &mut Visibility, &Mesh3d),
        (With<ActorShell>, Without<Shelled>),
    >,
    materials: Res<Assets<StandardMaterial>>,
) {
    for (entity, mut body, material, mesh) in &mut bodies {
        let look = parents
            .iter_ancestors(entity)
            .find_map(|parent| roots.get(parent).ok());
        let stale = body.1[0].is_some_and(|id| shells.get(id).is_ok_and(|(_, _, m)| m.0 != mesh.0));
        if look.is_none_or(|look| look.hero != body.0.hero)
            || stale
            || quality.rim_light() != body.1[1].is_some()
        {
            for id in body.1.into_iter().flatten() {
                commands.entity(id).try_despawn();
            }
            commands.entity(entity).try_remove::<Shelled>();
            continue;
        }
        let look = *look.unwrap_or(&body.0);
        let recolor = look != body.0;
        if recolor {
            body.0 = look;
        }
        let solid = materials
            .get(&material.0)
            .is_none_or(|m| matches!(m.alpha_mode, AlphaMode::Opaque | AlphaMode::Mask(_)));
        let wanted = if solid {
            Visibility::Inherited
        } else {
            Visibility::Hidden
        };
        for (id, color) in body.1.into_iter().zip([look.outline, look.rim]) {
            let Some(Ok((mut paint, mut visible, _))) = id.map(|id| shells.get_mut(id)) else {
                continue;
            };
            if recolor {
                *paint = tag(color);
            }
            visible.set_if_neq(wanted);
        }
    }
}
