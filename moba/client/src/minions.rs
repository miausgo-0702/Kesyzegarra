//! Lane minions: the drawn armies with authoritative release poses.
// i18n-strict

use bevy::prelude::*;

use crate::creature_models::{self, CreatureModels, Figure, wear};
use crate::creatures3d::{
    MinionAttackPulse, animate_creatures, setup_creature_assets, update_minion_attack_pulses,
};
use crate::net::{NetworkMinion, NetworkMinionAction, NetworkMinionKind};
use crate::sprite::in_models3d;
use crate::team::Team;

pub struct MinionVisualsPlugin;

impl Plugin for MinionVisualsPlugin {
    fn build(&self, app: &mut App) {
        app.add_plugins(creature_models::plugin)
            .add_systems(
                Startup,
                setup_creature_assets
                    .after(crate::persistence::load_persistent_client_settings)
                    .run_if(in_models3d()),
            )
            .add_systems(
                Update,
                (
                    attach_minion_models,
                    update_minion_attack_pulses,
                    animate_creatures,
                )
                    .chain()
                    .run_if(in_models3d()),
            );
    }
}

fn attach_minion_models(
    mut commands: Commands,
    models: Option<Res<CreatureModels>>,
    minions: Query<
        (
            Entity,
            &Team,
            Option<&NetworkMinionKind>,
            Option<&NetworkMinionAction>,
        ),
        (With<NetworkMinion>, Without<Figure>),
    >,
) {
    let Some(models) = models else { return };
    for (entity, team, kind, action) in &minions {
        // Network snapshots always supply the role. Old local visual fixtures
        // may omit it; they remain melee units.
        let role = kind.map(|kind| kind.0).unwrap_or_default();
        commands
            .entity(entity)
            .insert(MinionAttackPulse::at_sequence(
                action.map_or(0, |action| action.0),
            ));
        wear(&mut commands, entity, Figure::Minion(*team, role), &models);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::combat::CombatStats;
    use crate::creatures3d::test_app;
    use crate::model_scale::{ModelScaleSource, NormalizeModelScale};
    use crate::sprite::PlayerVisualMode;
    use shared::combat::MinionKind;

    const KINDS: [MinionKind; 3] = [MinionKind::Melee, MinionKind::Caster, MinionKind::Siege];

    fn minion_app() -> App {
        let mut app = test_app(PlayerVisualMode::Models3d);
        app.insert_resource(CreatureModels::blank());
        app
    }

    fn spawn_minion(app: &mut App, team: Team, kind: MinionKind, action: u64) -> Entity {
        app.world_mut()
            .spawn((
                NetworkMinion,
                NetworkMinionKind(kind),
                NetworkMinionAction(action),
                team,
                Transform::default(),
                Visibility::default(),
                CombatStats {
                    hp: 17.0,
                    max_hp: 25.0,
                    ..default()
                },
            ))
            .id()
    }

    fn tick(app: &mut App, frames: usize) {
        for _ in 0..frames {
            app.update();
        }
    }

    fn strength(app: &App, entity: Entity) -> f32 {
        let pulse = app.world().entity(entity).get::<MinionAttackPulse>();
        pulse.unwrap().strength()
    }

    #[test]
    fn mixed_minions_wear_their_team_and_role_once_and_leave_nothing_behind() {
        let mut app = minion_app();
        for _wave in 0..3 {
            let mut roots = Vec::new();
            for team in [Team::Green, Team::Blue] {
                for kind in KINDS {
                    roots.push((spawn_minion(&mut app, team, kind, 0), team, kind));
                }
            }
            tick(&mut app, 30);
            for (entity, team, kind) in &roots {
                let root = app.world().entity(*entity);
                assert_eq!(root.get::<Figure>(), Some(&Figure::Minion(*team, *kind)));
                assert_eq!(root.get::<CombatStats>().unwrap().hp, 17.0);
                assert_eq!(root.get::<Children>().unwrap().len(), 1);
                assert!(root.contains::<NormalizeModelScale>());
                assert!(root.contains::<ModelScaleSource>());
            }
            for (entity, _, _) in roots {
                app.world_mut().entity_mut(entity).despawn();
            }
            app.update();
            for left in [
                app.world_mut().query::<&Figure>().iter(app.world()).count(),
                app.world_mut()
                    .query::<&MinionAttackPulse>()
                    .iter(app.world())
                    .count(),
            ] {
                assert_eq!(left, 0);
            }
        }
    }

    #[test]
    fn release_poses_require_new_server_sequence_and_recover_without_replaying_history() {
        let mut app = minion_app();
        let melee = spawn_minion(&mut app, Team::Green, MinionKind::Melee, 7);
        let cannon = spawn_minion(&mut app, Team::Blue, MinionKind::Siege, 7);
        tick(&mut app, 6);
        // A loaded scene delivers its limbs by name.
        let arm = app
            .world_mut()
            .spawn((Name::new("arm.r"), Transform::default(), ChildOf(melee)))
            .id();
        tick(&mut app, 60);
        let turn = |app: &App| {
            let arm = app.world().entity(arm).get::<Transform>().unwrap();
            arm.rotation.angle_between(Quat::IDENTITY)
        };
        // Initial authoritative history does not release.
        assert_eq!(strength(&app, melee), 0.0);
        assert!(turn(&app) < 0.1);
        let release = |app: &mut App, action: u64| {
            for entity in [melee, cannon] {
                app.world_mut()
                    .entity_mut(entity)
                    .insert(NetworkMinionAction(action));
            }
            app.update();
        };
        release(&mut app, 8);
        assert!(strength(&app, melee) > 0.8 && strength(&app, cannon) > 0.8);
        assert!(turn(&app) > 0.8);
        tick(&mut app, 30);
        assert_eq!(strength(&app, melee), 0.0);
        assert!(turn(&app) < 0.1);
        for sequence in [8, 6, 8] {
            release(&mut app, sequence);
            assert_eq!(strength(&app, melee), 0.0);
        }
        // A skipped snapshot collapses to one latest release, never a queued burst.
        release(&mut app, 12);
        assert!(strength(&app, melee) > 0.8);
        tick(&mut app, 60);
        assert_eq!(strength(&app, melee), 0.0);
        assert_eq!(
            app.world().entity(melee).get::<CombatStats>().unwrap().hp,
            17.0
        );
    }

    #[test]
    fn sprite2d_minions_do_not_load_or_attach_3d_assets() {
        let mut app = test_app(PlayerVisualMode::Sprite2d);
        for team in [Team::Green, Team::Blue] {
            for kind in KINDS {
                spawn_minion(&mut app, team, kind, 0);
            }
        }
        tick(&mut app, 2);
        assert!(!app.world().contains_resource::<CreatureModels>());
        assert_eq!(app.world().resource::<Assets<Mesh>>().len(), 0);
        assert_eq!(app.world().resource::<Assets<StandardMaterial>>().len(), 0);
        assert_eq!(
            app.world_mut().query::<&Figure>().iter(app.world()).count(),
            0
        );
    }
}
