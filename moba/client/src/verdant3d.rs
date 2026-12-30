//! Authored 3D arenas are presentation only. Network entities remain the
//! owners of live structures; the static terrain scenes exclude their models.
use bevy::prelude::*;
use std::collections::HashMap;

use crate::combat::CombatStats;
use crate::decor::DecorRoot;
use crate::map_visuals::MapPropInstance;
use crate::maps::MapLayout;
use crate::net::{NetworkMapStructure, NetworkStructure, StructureKind};
use crate::sprite::{PlayerVisualMode, in_models3d};
use crate::team::Team;

pub struct Verdant3dPlugin;

impl Plugin for Verdant3dPlugin {
    fn build(&self, app: &mut App) {
        if app.is_plugin_added::<bevy::asset::AssetPlugin>() {
            bevy::asset::embedded_asset!(app, "verdant3d/aram.glb");
        }
        app.add_systems(
            Startup,
            (load_assets, spawn_environment)
                .chain()
                .run_if(in_models3d()),
        )
        .add_systems(
            PostUpdate,
            (
                spawn_ground,
                sync_arena_scenery,
                reconcile_structures,
                animate_nexus_rings,
            )
                .chain()
                .before(bevy::transform::TransformSystems::Propagate)
                .run_if(in_models3d()),
        );
    }
}

/// One persistent world root, independent of round/network teardown.
#[derive(Component)]
pub struct VerdantEnvironment;

/// The separately owned foliage layer shares the existing F4 debug toggle.
#[derive(Component)]
pub struct VerdantFoliage;

#[derive(Component)]
struct VerdantScenery;

#[derive(Component)]
struct PaintedGround;

#[derive(Component)]
pub(crate) struct AramEnvironment;

/// Exactly one scene child belongs to each authoritative structure root.
#[derive(Component)]
pub struct VerdantStructureVisual {
    pub owner: Entity,
}

#[derive(Component)]
struct AttachedStructure {
    visual: Entity,
    uses_default_key: bool,
}

/// The imported ring meshes have their own crystal-centred pivots.
fn animate_nexus_rings(
    time: Res<Time>,
    roots: Query<&VerdantStructureVisual>,
    kinds: Query<&StructureKind, With<NetworkStructure>>,
    parents: Query<&ChildOf>,
    mut rings: Query<(Entity, &Name, &mut Transform), (Without<NetworkStructure>, Without<Mesh3d>)>,
) {
    for (entity, name, mut transform) in &mut rings {
        let Some(index) = name
            .as_str()
            .strip_prefix("NexusOrbit-")
            .and_then(|n| n.parse::<usize>().ok())
        else {
            continue;
        };
        let Some(speed) = [0.24_f32, -0.17, 0.31].get(index) else {
            continue;
        };
        // Names alone are insufficient: only descendants of live base visuals animate.
        let mut ancestor = entity;
        let mut is_nexus = false;
        for _ in 0..32 {
            if let Ok(root) = roots.get(ancestor) {
                is_nexus = kinds
                    .get(root.owner)
                    .is_ok_and(|kind| *kind == StructureKind::BaseTower);
                break;
            }
            let Ok(parent) = parents.get(ancestor) else {
                break;
            };
            ancestor = parent.parent();
        }
        if !is_nexus {
            continue;
        }
        transform.rotation =
            Quat::from_rotation_y((time.elapsed_secs() * speed).rem_euclid(std::f32::consts::TAU));
    }
}

/// Structure keys of the shipped layout. Each has its own cut of the painting,
/// so a building only repeats its drawing on the spot it was drawn for.
const DRAWN: [&str; 18] = [
    "base_green",
    "base_blue",
    "mid_green_outer",
    "mid_blue_outer",
    "mid_green_nexus",
    "mid_blue_nexus",
    "top_green_outer",
    "top_green_inner",
    "top_green_nexus",
    "top_blue_outer",
    "top_blue_inner",
    "top_blue_nexus",
    "bot_green_outer",
    "bot_green_inner",
    "bot_green_nexus",
    "bot_blue_outer",
    "bot_blue_inner",
    "bot_blue_nexus",
];

#[derive(Resource, Clone)]
pub(crate) struct VerdantAssets {
    environment: Handle<WorldAsset>,
    foliage: Handle<WorldAsset>,
    structures: HashMap<&'static str, Handle<WorldAsset>>,
}

impl VerdantAssets {
    /// Every world scene, for the boot splash's progress.
    pub(crate) fn handles(&self) -> Vec<bevy::asset::UntypedHandle> {
        [&self.environment, &self.foliage]
            .into_iter()
            .chain(self.structures.values())
            .map(|handle| handle.clone().untyped())
            .collect()
    }

    /// Custom maps may add towers of their own: those borrow the road tower.
    fn structure(&self, kind: StructureKind, team: Team, key: Option<&str>) -> Handle<WorldAsset> {
        key.filter(|key| key.starts_with("base_") == (kind == StructureKind::BaseTower))
            .and_then(|key| self.structures.get(key))
            .unwrap_or_else(|| &self.structures[default_structure_key(kind, team)])
            .clone()
    }
}

fn default_structure_key(kind: StructureKind, team: Team) -> &'static str {
    match (kind, team) {
        (StructureKind::Tower, Team::Green) => "mid_green_outer",
        (StructureKind::Tower, Team::Blue) => "mid_blue_outer",
        (StructureKind::BaseTower, Team::Green) => "base_green",
        (StructureKind::BaseTower, Team::Blue) => "base_blue",
    }
}

#[derive(Resource)]
struct AramAssets([Handle<WorldAsset>; 5]);

impl AramAssets {
    fn load(server: &AssetServer) -> Self {
        Self(std::array::from_fn(|index| {
            server.load(
                bevy::gltf::GltfAssetLabel::Scene(index)
                    .from_asset("embedded://client/verdant3d/aram.glb"),
            )
        }))
    }

    fn structure(&self, kind: StructureKind, team: Team) -> Handle<WorldAsset> {
        let index = match (kind, team) {
            (StructureKind::Tower, Team::Green) => 1,
            (StructureKind::Tower, Team::Blue) => 2,
            (StructureKind::BaseTower, Team::Green) => 3,
            (StructureKind::BaseTower, Team::Blue) => 4,
        };
        self.0[index].clone()
    }
}

pub(crate) fn default_structure_profile(kind: StructureKind, team: Team) -> &'static str {
    match (kind, team) {
        (StructureKind::Tower, Team::Green) => "tower_green",
        (StructureKind::Tower, Team::Blue) => "tower_blue",
        (StructureKind::BaseTower, Team::Green) => "base_green",
        (StructureKind::BaseTower, Team::Blue) => "base_blue",
    }
}

fn default_structure_model(kind: StructureKind, team: Team) -> String {
    structure_scene(default_structure_key(kind, team))
}

fn structure_scene(key: &str) -> String {
    format!("battlefield/structures/{key}.glb#Scene0")
}

fn load_assets(
    mut commands: Commands,
    mode: Res<PlayerVisualMode>,
    server: Option<Res<AssetServer>>,
) {
    if *mode != PlayerVisualMode::Models3d {
        return;
    }
    let Some(server) = server else {
        return;
    };
    commands.insert_resource(VerdantAssets {
        environment: server.load("battlefield/rock.glb#Scene0"),
        foliage: server.load("battlefield/groves.glb#Scene0"),
        structures: DRAWN
            .into_iter()
            .map(|key| (key, server.load(structure_scene(key))))
            .collect(),
    });
}

/// The drawing itself: the ground plane, which runs on into mist past its edge.
fn spawn_ground(
    mut commands: Commands,
    materials: Option<Res<grieta_visuals::board::BoardMaterials>>,
    meshes: Option<ResMut<Assets<Mesh>>>,
    ground: Query<(), With<PaintedGround>>,
) {
    let (Some(materials), Some(mut meshes)) = (materials, meshes) else {
        return;
    };
    if !ground.is_empty() {
        return;
    }
    let half = Vec2::splat(grieta_visuals::board::HALF_EXTENT + 150.0);
    commands.spawn((
        PaintedGround,
        VerdantScenery,
        Name::new("Battlefield / painted ground"),
        Mesh3d(meshes.add(Plane3d::new(Vec3::Y, half))),
        MeshMaterial3d(materials.ground.clone()),
        bevy::light::NotShadowCaster,
        Visibility::Inherited,
        Transform::from_xyz(grieta_visuals::board::CENTRE_X, 0.0, 0.0),
    ));
}

fn spawn_environment(
    mut commands: Commands,
    mode: Res<PlayerVisualMode>,
    layout: Res<MapLayout>,
    assets: Option<Res<VerdantAssets>>,
    existing: Query<Entity, With<VerdantEnvironment>>,
) {
    if *mode != PlayerVisualMode::Models3d || !existing.is_empty() {
        return;
    }
    let Some(assets) = assets else { return };
    // Cut from the painting in world metres; see `art/battlefield`.
    commands.spawn((
        VerdantEnvironment,
        VerdantScenery,
        WorldAssetRoot(assets.environment.clone()),
        Visibility::Inherited,
        Transform::IDENTITY,
        Name::new("Verdant / environment"),
    ));
    commands.spawn((
        VerdantFoliage,
        VerdantScenery,
        DecorRoot,
        WorldAssetRoot(assets.foliage.clone()),
        Visibility::Inherited,
        Transform::IDENTITY,
        Name::new("Verdant / foliage (F4)"),
    ));
    info!(
        "Battlefield: painted ground, rock, groves and live structure scenes; authoritative center lane {:.1} m",
        layout.center_lane_distance()
    );
}

fn sync_arena_scenery(
    mut commands: Commands,
    layout: Res<MapLayout>,
    server: Option<Res<AssetServer>>,
    mut verdant: Query<(&mut Visibility, Has<VerdantFoliage>), With<VerdantScenery>>,
    mut aram: Query<&mut Visibility, (With<AramEnvironment>, Without<VerdantScenery>)>,
    mut old_foliage: Local<Option<Visibility>>,
) {
    let is_aram = layout.is_aram();
    if is_aram
        && aram.is_empty()
        && let Some(server) = server
    {
        let assets = AramAssets::load(&server);
        commands.spawn((
            AramEnvironment,
            WorldAssetRoot(assets.0[0].clone()),
            Visibility::Inherited,
            Name::new("ARAM / environment"),
        ));
        commands.insert_resource(assets);
    }
    for (mut visibility, foliage) in &mut verdant {
        let desired = if is_aram {
            if foliage && old_foliage.is_none() {
                *old_foliage = Some(*visibility);
            }
            Visibility::Hidden
        } else if foliage {
            old_foliage.take().unwrap_or(*visibility)
        } else {
            Visibility::Inherited
        };
        visibility.set_if_neq(desired);
    }
    let desired = if is_aram {
        Visibility::Inherited
    } else {
        Visibility::Hidden
    };
    for mut visibility in &mut aram {
        visibility.set_if_neq(desired);
    }
}

fn structure_transform(layout: &MapLayout, root: &Transform) -> Transform {
    if layout.is_aram() {
        // Native ARAM GLB scene groups pivot at the static platforms' top.
        return Transform::from_xyz(0.0, 0.27 - root.translation.y, 0.0);
    }
    let ground = layout.terrain_height_3d(root.translation.x, root.translation.z);
    // The authoritative root's Y is the legacy box center. Keep that root
    // intact and move only its presentation child to the exported ground pivot.
    Transform::from_xyz(0.0, ground - root.translation.y, 0.0)
}

fn reconcile_structures(
    mut commands: Commands,
    mode: Res<PlayerVisualMode>,
    layout: Res<MapLayout>,
    assets: Option<Res<VerdantAssets>>,
    aram_assets: Option<Res<AramAssets>>,
    mut roots: Query<
        (
            Entity,
            &Transform,
            &StructureKind,
            &Team,
            &CombatStats,
            Option<&mut AttachedStructure>,
            Option<&NetworkMapStructure>,
        ),
        With<NetworkStructure>,
    >,
    mut visuals: Query<
        (
            &WorldAssetRoot,
            &mut Transform,
            &mut Visibility,
            &VerdantStructureVisual,
            Option<&mut MapPropInstance>,
        ),
        Without<NetworkStructure>,
    >,
) {
    if *mode != PlayerVisualMode::Models3d {
        return;
    }
    let is_aram = layout.is_aram();
    let scene_for = |kind, team, key: Option<&str>| {
        if is_aram {
            aram_assets
                .as_ref()
                .map(|assets| assets.structure(kind, team))
        } else {
            assets
                .as_ref()
                .map(|assets| assets.structure(kind, team, key))
        }
    };
    for (owner, root, kind, team, stats, attached, config) in &mut roots {
        let key = config.filter(|v| !v.key.is_empty()).map(|v| v.key.as_str());
        let Some(scene) = scene_for(*kind, *team, key) else {
            continue;
        };
        let profile = config.filter(|v| !v.visual_profile.is_empty()).map_or_else(
            || default_structure_profile(*kind, *team),
            |v| v.visual_profile.as_str(),
        );
        let transform = structure_transform(&layout, root);
        let visibility = if stats.hp > 0.0 {
            Visibility::Inherited
        } else {
            Visibility::Hidden
        };
        if let Some(mut attached) = attached
            && let Ok((
                current_scene,
                mut current_transform,
                mut current_visibility,
                visual,
                marker,
            )) = visuals.get_mut(attached.visual)
            && visual.owner == owner
        {
            if current_scene.0 == scene {
                current_transform.set_if_neq(transform);
                current_visibility.set_if_neq(visibility);
                if let Some(mut marker) = marker {
                    if let Some(key) = key {
                        if marker.key != key {
                            marker.key = key.to_owned();
                        }
                    } else if !attached.uses_default_key {
                        marker.key = format!("structure:{}", owner.to_bits());
                    }
                    if attached.uses_default_key != key.is_none() {
                        attached.uses_default_key = key.is_none();
                    }
                    if marker.archetype != profile {
                        marker.archetype = profile.to_owned();
                    }
                }
                continue;
            }
            // A restarted server can reuse an ID for another kind/team. The
            // old presentation owns both authored mesh IDs and cached bounds;
            // replace that child as a unit while preserving the network owner.
            commands.entity(attached.visual).despawn();
        }
        let name = if is_aram { "ARAM" } else { "Verdant" };
        let mut child = commands.spawn((
            WorldAssetRoot(scene),
            transform,
            visibility,
            VerdantStructureVisual { owner },
            Name::new(format!("{name} / {team:?} {kind:?}")),
        ));
        if !is_aram {
            child.insert(MapPropInstance::structure(
                key.map_or_else(|| format!("structure:{}", owner.to_bits()), str::to_owned),
                profile.to_owned(),
                default_structure_model(*kind, *team),
            ));
        }
        let child = child.id();
        commands
            .entity(owner)
            .add_child(child)
            .insert(AttachedStructure {
                visual: child,
                uses_default_key: key.is_none(),
            });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn aram_loads_its_authored_scenes_and_restores_verdant_after_exit() {
        let mut app = crate::test_support::asset_app();
        app.insert_resource(PlayerVisualMode::Models3d)
            .init_resource::<MapLayout>()
            .add_plugins(Verdant3dPlugin);
        app.finish();
        app.cleanup();
        app.update();

        let owner = structure(&mut app, StructureKind::Tower, Team::Green);
        let foliage = app
            .world_mut()
            .query_filtered::<Entity, With<VerdantFoliage>>()
            .single(app.world())
            .unwrap();
        *app.world_mut().get_mut::<Visibility>(foliage).unwrap() = Visibility::Visible;
        app.update();
        let verdant_tower = app.world().get::<AttachedStructure>(owner).unwrap().visual;

        app.insert_resource(MapLayout::aram());
        let deadline = std::time::Instant::now() + std::time::Duration::from_secs(8);
        loop {
            app.update();
            let server = app.world().resource::<AssetServer>();
            let assets = app.world().resource::<AramAssets>();
            if assets
                .0
                .iter()
                .all(|asset| server.is_loaded_with_dependencies(asset.id()))
            {
                break;
            }
            assert!(
                std::time::Instant::now() < deadline,
                "ARAM GLB did not load"
            );
            std::thread::sleep(std::time::Duration::from_millis(3));
        }
        let terrain = app
            .world_mut()
            .query_filtered::<Entity, With<AramEnvironment>>()
            .single(app.world())
            .unwrap();
        let aram_tower = app.world().get::<AttachedStructure>(owner).unwrap().visual;
        assert_ne!(aram_tower, verdant_tower);
        assert!(app.world().get_entity(verdant_tower).is_err());
        assert!(app.world().get::<MapPropInstance>(aram_tower).is_none());
        assert_eq!(
            app.world().get::<WorldAssetRoot>(aram_tower).unwrap().0,
            app.world()
                .resource::<AramAssets>()
                .structure(StructureKind::Tower, Team::Green)
        );
        assert!(
            app.world_mut()
                .query_filtered::<&Visibility, With<VerdantScenery>>()
                .iter(app.world())
                .all(|visibility| *visibility == Visibility::Hidden)
        );
        assert_eq!(
            app.world().get::<Visibility>(terrain),
            Some(&Visibility::Inherited)
        );
        app.world_mut().get_mut::<CombatStats>(owner).unwrap().hp = 0.0;
        app.update();
        assert_eq!(
            app.world().get::<Visibility>(aram_tower),
            Some(&Visibility::Hidden)
        );

        app.insert_resource(MapLayout::default());
        app.update();
        assert!(app.world().get_entity(aram_tower).is_err());
        assert_eq!(
            app.world().get::<Visibility>(foliage),
            Some(&Visibility::Visible)
        );
        assert_eq!(
            app.world().get::<Visibility>(terrain),
            Some(&Visibility::Hidden)
        );
    }

    #[test]
    fn nexus_rings_rotate_around_their_pivots_without_moving_the_base() {
        let mut app = App::new();
        app.init_resource::<Time>()
            .add_systems(Update, animate_nexus_rings);
        let base = app
            .world_mut()
            .spawn((
                NetworkStructure,
                StructureKind::BaseTower,
                Transform::IDENTITY,
            ))
            .id();
        let visual = app
            .world_mut()
            .spawn(VerdantStructureVisual { owner: base })
            .id();
        let pivot = Vec3::new(0.0, 7.33, 0.0);
        let ring = app
            .world_mut()
            .spawn((
                Name::new("NexusOrbit-0"),
                Transform::from_translation(pivot),
                ChildOf(visual),
            ))
            .id();
        let foreign = app
            .world_mut()
            .spawn((Name::new("NexusOrbit-0"), Transform::IDENTITY))
            .id();
        app.world_mut()
            .resource_mut::<Time>()
            .advance_by(std::time::Duration::from_secs(2));
        app.update();
        let actual = app.world().get::<Transform>(ring).unwrap();
        assert_eq!(actual.translation, pivot);
        assert_ne!(actual.rotation, Quat::IDENTITY);
        assert_eq!(
            *app.world().get::<Transform>(base).unwrap(),
            Transform::IDENTITY
        );
        assert_eq!(
            *app.world().get::<Transform>(foreign).unwrap(),
            Transform::IDENTITY
        );
    }

    fn fixture(mode: PlayerVisualMode) -> App {
        let mut app = App::new();
        app.insert_resource(mode).init_resource::<MapLayout>();
        let mut scenes = Assets::<WorldAsset>::default();
        let mut scene = || scenes.add(WorldAsset::new(World::new()));
        app.insert_resource(VerdantAssets {
            environment: scene(),
            foliage: scene(),
            structures: DRAWN.into_iter().map(|key| (key, scene())).collect(),
        });
        app.insert_resource(scenes)
            .add_systems(Update, (spawn_environment, reconcile_structures).chain());
        app
    }

    fn structure(app: &mut App, kind: StructureKind, team: Team) -> Entity {
        let layout = *app.world().resource::<MapLayout>();
        let location = match kind {
            StructureKind::Tower => Vec3::new(20.0, 2.0, 20.0),
            StructureKind::BaseTower => match team {
                Team::Green => layout.home_spawn,
                Team::Blue => layout.away_spawn,
            },
        };
        app.world_mut()
            .spawn((
                NetworkStructure,
                kind,
                team,
                Transform::from_translation(location),
                CombatStats {
                    hp: 100.0,
                    max_hp: 100.0,
                    ..default()
                },
            ))
            .id()
    }

    #[test]
    fn sprite2d_never_loads_or_spawns_the_verdant_scene() {
        let mut app = App::new();
        app.insert_resource(PlayerVisualMode::Sprite2d)
            .init_resource::<MapLayout>()
            .add_plugins(Verdant3dPlugin);
        app.update();
        assert!(!app.world().contains_resource::<VerdantAssets>());
        assert_eq!(
            app.world_mut()
                .query::<&WorldAssetRoot>()
                .iter(app.world())
                .count(),
            0
        );
    }

    #[test]
    fn repeated_snapshots_keep_one_environment_and_eight_shared_structure_children() {
        let mut app = fixture(PlayerVisualMode::Models3d);
        let mut owners = Vec::new();
        for team in [Team::Green, Team::Blue] {
            owners.push(structure(&mut app, StructureKind::BaseTower, team));
            for _ in 0..3 {
                owners.push(structure(&mut app, StructureKind::Tower, team));
            }
        }
        for _ in 0..20 {
            app.update();
        }
        assert_eq!(
            app.world_mut()
                .query::<&VerdantEnvironment>()
                .iter(app.world())
                .count(),
            1
        );
        assert_eq!(
            app.world_mut()
                .query::<&VerdantFoliage>()
                .iter(app.world())
                .count(),
            1
        );
        assert_eq!(
            app.world_mut()
                .query::<&VerdantStructureVisual>()
                .iter(app.world())
                .count(),
            8
        );
        assert_eq!(app.world().resource::<Assets<WorldAsset>>().len(), 20);
        let assets = app.world().resource::<VerdantAssets>();
        for owner in &owners {
            let entity = app.world().entity(*owner);
            let child = entity.get::<AttachedStructure>().unwrap().visual;
            assert_eq!(entity.get::<Children>().unwrap().len(), 1);
            let visual = app.world().entity(child);
            assert_eq!(
                visual.get::<VerdantStructureVisual>().unwrap().owner,
                *owner
            );
            assert_eq!(visual.get::<ChildOf>().unwrap().parent(), *owner);
            assert_eq!(
                visual.get::<WorldAssetRoot>().unwrap().0,
                assets.structure(
                    *entity.get::<StructureKind>().unwrap(),
                    *entity.get::<Team>().unwrap(),
                    None,
                )
            );
            assert!(entity.get::<Mesh3d>().is_none());
        }
    }

    #[test]
    fn damage_death_and_rematch_preserve_hp_ownership_without_scene_accumulation() {
        let mut app = fixture(PlayerVisualMode::Models3d);
        let owner = structure(&mut app, StructureKind::Tower, Team::Green);
        app.update();
        let child = app.world().get::<AttachedStructure>(owner).unwrap().visual;
        let scene = app.world().get::<WorldAssetRoot>(child).unwrap().0.clone();
        app.world_mut().get_mut::<CombatStats>(owner).unwrap().hp = 37.0;
        app.update();
        assert_eq!(app.world().get::<CombatStats>(owner).unwrap().hp, 37.0);
        assert_eq!(
            *app.world().get::<Visibility>(child).unwrap(),
            Visibility::Inherited
        );
        app.world_mut().get_mut::<CombatStats>(owner).unwrap().hp = 0.0;
        app.update();
        assert_eq!(
            *app.world().get::<Visibility>(child).unwrap(),
            Visibility::Hidden
        );
        // A reset using the same server ID/entity restores the existing scene.
        app.world_mut().get_mut::<CombatStats>(owner).unwrap().hp = 100.0;
        app.update();
        assert_eq!(
            app.world().get::<AttachedStructure>(owner).unwrap().visual,
            child
        );
        assert_eq!(
            *app.world().get::<Visibility>(child).unwrap(),
            Visibility::Inherited
        );
        // Disconnect/full rematch teardown recursively removes the owned child.
        app.world_mut().despawn(owner);
        assert!(app.world().get_entity(child).is_err());
        let restored = structure(&mut app, StructureKind::Tower, Team::Green);
        app.update();
        let restored_child = app
            .world()
            .get::<AttachedStructure>(restored)
            .unwrap()
            .visual;
        assert_eq!(
            app.world().get::<WorldAssetRoot>(restored_child).unwrap().0,
            scene
        );
        assert_eq!(
            app.world_mut()
                .query::<&VerdantStructureVisual>()
                .iter(app.world())
                .count(),
            1
        );
        assert_eq!(
            app.world_mut()
                .query::<&VerdantEnvironment>()
                .iter(app.world())
                .count(),
            1
        );
    }

    #[test]
    fn reused_owner_kind_or_team_replaces_authored_visual_and_all_cached_descendants() {
        let mut app = fixture(PlayerVisualMode::Models3d);
        let owner = structure(&mut app, StructureKind::Tower, Team::Green);
        app.update();
        let original = app.world().get::<AttachedStructure>(owner).unwrap().visual;
        let old_model = app
            .world_mut()
            .spawn((Transform::IDENTITY, ChildOf(original)))
            .id();
        app.world_mut()
            .entity_mut(owner)
            .insert(NetworkMapStructure {
                key: "same-id".into(),
                visual_profile: "custom-tower".into(),
                ..default()
            });
        app.update();
        assert_eq!(
            app.world().get::<AttachedStructure>(owner).unwrap().visual,
            original,
            "profile changes use the normal safe replacement lifecycle"
        );
        for (kind, team, model) in [
            (
                StructureKind::BaseTower,
                Team::Blue,
                "battlefield/structures/base_blue.glb#Scene0",
            ),
            (
                StructureKind::Tower,
                Team::Green,
                "battlefield/structures/mid_green_outer.glb#Scene0",
            ),
        ] {
            let previous = app.world().get::<AttachedStructure>(owner).unwrap().visual;
            app.world_mut().entity_mut(owner).insert((kind, team));
            app.update();
            let current = app.world().get::<AttachedStructure>(owner).unwrap().visual;
            assert_ne!(current, previous);
            assert!(app.world().get_entity(previous).is_err());
            assert!(app.world().get_entity(old_model).is_err());
            assert_eq!(app.world().get::<Children>(owner).unwrap().len(), 1);
            assert_eq!(app.world().get::<CombatStats>(owner).unwrap().hp, 100.0);
            let binding = app.world().get::<MapPropInstance>(current).unwrap();
            assert_eq!(binding.authored_model.as_deref(), Some(model));
            assert!(!binding.geometry_ready);
            assert_eq!(binding.key, "same-id");
        }
    }

    #[test]
    fn structure_offsets_cancel_authoritative_box_centers() {
        let layout = MapLayout::default();
        for root in [Vec3::new(20.0, 2.0, 20.0), layout.home_spawn] {
            let visual = structure_transform(&layout, &Transform::from_translation(root));
            assert!((root.y + visual.translation.y).abs() < 0.00001);
            assert_eq!(visual.rotation, Quat::IDENTITY);
        }
    }
}
