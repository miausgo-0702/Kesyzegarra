//! Client-side raid-boss presentation (TASK-19).
//!
//! The server replicates bosses as neutrals with boss camp types; this module
//! dresses them as the drawn ember dragon and stone colossus of
//! `creature_models`, with floating names. The HP bar comes for free via
//! the shared `CombatStats`/`CombatBars` pipeline.
// i18n-strict

use bevy::prelude::*;

use crate::camera::MainCamera;
use crate::creature_models::{CreatureModels, Figure, wear};
use crate::model_scale::NormalizeModelScale;
use crate::net::NeutralCampType;
use crate::sprite::in_models3d;

/// World-space clearance between the model top and the nameplate anchor.
const NAMEPLATE_CLEARANCE: f32 = 0.55;
/// Fallback anchor height while the boss model is still loading.
const NAMEPLATE_FALLBACK_HEIGHT: f32 = 1.2;
/// Horizontal centering offset for the projected nameplate text (px).
const NAMEPLATE_HALF_WIDTH: f32 = 56.0;
const NAMEPLATE_COLOR: Color = Color::srgba(1.0, 0.82, 0.35, 1.0);

/// Marks a networked neutral entity as a raid boss and names its model.
#[derive(Component, Clone, Copy, Debug)]
pub struct BossVisual {
    pub camp_type: NeutralCampType,
}

/// Screen-space nameplate following one boss entity.
#[derive(Component)]
struct BossNameplate {
    boss: Entity,
}

/// Stable identifier of a boss in entity `Name`s and QA lookups. It keeps
/// the historical English spelling so existing names do not change, and it
/// is never translated (the nameplate text is `i18n::data::boss`).
pub(crate) fn boss_name_id(camp_type: NeutralCampType) -> &'static str {
    match camp_type {
        NeutralCampType::WendigoBoss => "Wendigo", // i18n-allow: stable id
        NeutralCampType::WindDragon => "Wind Dragon", // i18n-allow: stable QA id
        NeutralCampType::StoneDragon => "Stone Dragon", // i18n-allow: stable QA id
        NeutralCampType::KingMutatioBoss => "King Mutatio", // i18n-allow: stable id
        _ => "Neutral",                            // i18n-allow: stable id
    }
}

pub struct BossesPlugin;

impl Plugin for BossesPlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(
            Update,
            (attach_boss_models, update_boss_nameplates).run_if(in_models3d()),
        );
    }
}

/// Attach the drawn model and a nameplate to each authoritative boss.
fn attach_boss_models(
    mut commands: Commands,
    models: Option<Res<CreatureModels>>,
    new_bosses: Query<(Entity, &BossVisual), Without<Figure>>,
) {
    let Some(models) = models else { return };
    for (boss_entity, visual) in &new_bosses {
        let figure = if visual.camp_type == NeutralCampType::WendigoBoss {
            Figure::Colossus
        } else {
            Figure::Dragon
        };
        wear(&mut commands, boss_entity, figure, &models);

        info!(
            "Boss spawned on client: {} ({:?})",
            boss_name_id(visual.camp_type),
            visual.camp_type
        );
        commands.spawn((
            crate::i18n::Localized::new(crate::i18n::data::boss_key(visual.camp_type)).into_text(),
            TextFont {
                font_size: (18.0).into(),
                ..default()
            },
            TextColor(NAMEPLATE_COLOR),
            Node {
                position_type: PositionType::Absolute,
                left: Val::Px(-1000.0),
                top: Val::Px(-1000.0),
                ..default()
            },
            ZIndex(9),
            BossNameplate { boss: boss_entity },
            // The Name is the stable boss id, never the (translatable) label.
            Name::new(format!("BossNameplate-{}", boss_name_id(visual.camp_type))),
        ));
    }
}

/// Projects each boss nameplate above its model top in screen space; the
/// nameplate despawns with its boss.
fn update_boss_nameplates(
    mut commands: Commands,
    camera_query: Query<(&Camera, &GlobalTransform), With<MainCamera>>,
    bosses: Query<(&GlobalTransform, &NormalizeModelScale), With<BossVisual>>,
    mut nameplates: Query<(Entity, &BossNameplate, &mut Node, &mut Visibility)>,
    ui_scale: Option<Res<UiScale>>,
) {
    let camera = camera_query.single().ok();
    for (plate_entity, plate, mut node, mut visibility) in &mut nameplates {
        let Ok((boss_transform, normalization)) = bosses.get(plate.boss) else {
            commands.entity(plate_entity).despawn();
            continue;
        };
        let Some((camera, camera_transform)) = camera else {
            *visibility = Visibility::Hidden;
            continue;
        };
        let head_height = normalization
            .head_local_y
            .unwrap_or(NAMEPLATE_FALLBACK_HEIGHT);
        let anchor = boss_transform.translation() + Vec3::Y * (head_height + NAMEPLATE_CLEARANCE);
        match camera.world_to_viewport(camera_transform, anchor) {
            Ok(screen) => {
                let screen = crate::hud_layout::world_to_ui(screen, ui_scale.as_deref());
                node.left = Val::Px(screen.x - NAMEPLATE_HALF_WIDTH);
                node.top = Val::Px(screen.y);
                *visibility = Visibility::Visible;
            }
            Err(_) => {
                *visibility = Visibility::Hidden;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::combat::CombatStats;
    use crate::creatures3d::test_app;
    use crate::net::{NetworkNeutral, NeutralAiState, NeutralAiStateTag};
    use crate::sprite::PlayerVisualMode;

    fn boss_app(mode: PlayerVisualMode) -> App {
        let mut app = test_app(mode);
        if mode == PlayerVisualMode::Models3d {
            app.insert_resource(CreatureModels::blank());
        }
        app.add_systems(Update, (attach_boss_models, update_boss_nameplates).chain());
        app
    }

    fn spawn_boss(app: &mut App, camp_type: NeutralCampType) -> Entity {
        app.world_mut()
            .spawn((
                NetworkNeutral,
                BossVisual { camp_type },
                NeutralAiStateTag(NeutralAiState::Aggro),
                Transform::default(),
                Visibility::default(),
                CombatStats {
                    hp: 540.0,
                    max_hp: 900.0,
                    ..default()
                },
            ))
            .id()
    }

    fn plates(app: &mut App) -> Vec<(Entity, String)> {
        app.world_mut()
            .query::<(&BossNameplate, &Text)>()
            .iter(app.world())
            .map(|(plate, text)| (plate.boss, text.0.clone()))
            .collect()
    }

    #[test]
    fn both_boss_roles_keep_models_names_hp_and_clean_respawn_ownership() {
        let mut app = boss_app(PlayerVisualMode::Models3d);
        for _round in 0..3 {
            let colossus = spawn_boss(&mut app, NeutralCampType::WendigoBoss);
            let king = spawn_boss(&mut app, NeutralCampType::KingMutatioBoss);
            for _snapshot in 0..60 {
                app.world_mut()
                    .entity_mut(colossus)
                    .insert(NeutralAiStateTag(NeutralAiState::Idle));
                app.update();
            }
            for (entity, figure) in [(colossus, Figure::Colossus), (king, Figure::Dragon)] {
                let root = app.world().entity(entity);
                assert_eq!(root.get::<Figure>(), Some(&figure));
                assert_eq!(root.get::<Children>().unwrap().len(), 1);
                assert!(root.contains::<NormalizeModelScale>());
                assert_eq!(root.get::<CombatStats>().unwrap().hp, 540.0);
            }
            let names = plates(&mut app);
            assert!(names.contains(&(colossus, "Stone Colossus".into())));
            assert!(names.contains(&(king, "Flame Dragon · 3/3".into())));
            assert_eq!(names.len(), 2);
            app.world_mut().entity_mut(colossus).despawn();
            app.world_mut().entity_mut(king).despawn();
            app.update();
            // Cleanup also works when no camera exists (disconnect/rematch).
            assert!(plates(&mut app).is_empty());
            assert_eq!(
                app.world_mut().query::<&Mesh3d>().iter(app.world()).count(),
                0
            );
        }
    }

    #[test]
    fn sprite2d_bosses_keep_gameplay_identity_without_3d_attachments() {
        let mut app = boss_app(PlayerVisualMode::Sprite2d);
        let colossus = spawn_boss(&mut app, NeutralCampType::WendigoBoss);
        let king = spawn_boss(&mut app, NeutralCampType::KingMutatioBoss);
        for _ in 0..3 {
            app.update();
        }
        for entity in [colossus, king] {
            let root = app.world().entity(entity);
            assert!(root.contains::<BossVisual>() && root.contains::<CombatStats>());
            assert!(!root.contains::<Children>() && !root.contains::<Figure>());
        }
        assert!(plates(&mut app).is_empty());
    }
}
