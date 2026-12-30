//! The introduction for new players, in two parts: illustrated pages on the
//! home screen that explain the game, then a coach in the first match that asks
//! for one action at a time and moves on when the player has done it. Both can
//! be skipped, are shown once, and reopen from the home screen's info button.
// i18n-strict
use bevy::prelude::*;

use crate::{
    combat::CombatStats,
    frontend::AppScreen,
    help_overlay::BeginnerTips,
    i18n::Localized,
    mobile_controls::MobileControls,
    net::{ClientSession, PlayerActionFacing, PlayerEquipment, PlayerProgression},
    player::Player,
    ui::{
        Activated, ModalId, ModalRoot, TestId, UiActionAppExt,
        kit_assets::Icon,
        modal::ModalStack,
        theme::{self, ButtonKind, Form, TextStyle},
        tokens::{Metric, TextRole, border, color, radius, space},
        widgets::{ButtonSize, button_node, icon_node, spawn_button},
    },
};

/// Picture, title and body of each page.
const PAGES: [(&str, &str, &str); 7] = [
    ("welcome", "tutorial.welcome.title", "tutorial.welcome.body"),
    ("map", "tutorial.map.title", "tutorial.map.body"),
    ("lane", "tutorial.lane.title", "tutorial.lane.body"),
    (
        "champions",
        "tutorial.champions.title",
        "tutorial.champions.body",
    ),
    (
        "controls",
        "tutorial.controls.title",
        "tutorial.controls.body",
    ),
    ("grow", "tutorial.grow.title", "tutorial.grow.body"),
    ("bosses", "tutorial.bosses.title", "tutorial.bosses.body"),
];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Step {
    Move,
    Shop,
    Attack,
    Skill,
    Upgrade,
    Recall,
    Win,
}

impl Step {
    const ALL: [Self; 7] = [
        Self::Move,
        Self::Shop,
        Self::Attack,
        Self::Skill,
        Self::Upgrade,
        Self::Recall,
        Self::Win,
    ];
    fn text(self) -> (Icon, &'static str, &'static str) {
        match self {
            Self::Move => (
                Icon::HudDash,
                "tutorial.step.move.title",
                "tutorial.step.move.body",
            ),
            Self::Shop => (
                Icon::NavShoppingBag,
                "tutorial.step.shop.title",
                "tutorial.step.shop.body",
            ),
            Self::Attack => (
                Icon::HudAttack,
                "tutorial.step.attack.title",
                "tutorial.step.attack.body",
            ),
            Self::Skill => (
                Icon::NavStar,
                "tutorial.step.skill.title",
                "tutorial.step.skill.body",
            ),
            Self::Upgrade => (
                Icon::HudLevelUp,
                "tutorial.step.upgrade.title",
                "tutorial.step.upgrade.body",
            ),
            Self::Recall => (
                Icon::HudRecall,
                "tutorial.step.recall.title",
                "tutorial.step.recall.body",
            ),
            Self::Win => (
                Icon::HudTower,
                "tutorial.step.win.title",
                "tutorial.step.win.body",
            ),
        }
    }
    /// Advice without an action to wait for stays up this long.
    fn reading_time(self) -> Option<f32> {
        matches!(self, Self::Recall | Self::Win).then_some(10.0)
    }
}

/// How long a finished step shows its tick.
const PRAISE: f32 = 1.4;
/// World units walked that count as having moved.
const WALK: f32 = 4.0;

#[derive(Resource, Default)]
pub(crate) struct Tutorial {
    page: Option<usize>,
    coach: Option<Coach>,
}

impl Tutorial {
    pub(crate) fn is_open(&self) -> bool {
        self.page.is_some()
    }
    /// Shows the pages again.
    pub(crate) fn open(&mut self) {
        self.page = Some(0);
    }
}

/// What the local hero did, as the server confirmed it.
#[derive(Clone, Copy, Default, PartialEq, Debug)]
struct Deeds {
    at: Vec2,
    actions: u64,
    mana: f32,
    ranks: u32,
    items: usize,
    /// Items can be bought where the hero stands.
    in_shop: bool,
}

#[derive(Debug)]
struct Coach {
    step: usize,
    /// Left the base without buying: asked again on the next visit.
    owes_shop: bool,
    /// The step that a late visit to the shop interrupted.
    interrupted: Option<usize>,
    walked: f32,
    /// Counts of the running step, taken when it began.
    start: Deeds,
    last: Deeds,
    age: f32,
    done: Option<f32>,
}

impl Coach {
    fn new(now: Deeds) -> Self {
        Self {
            step: 0,
            owes_shop: false,
            interrupted: None,
            walked: 0.0,
            start: now,
            last: now,
            age: 0.0,
            done: None,
        }
    }

    fn step(&self) -> Option<Step> {
        Step::ALL.get(self.step).copied()
    }

    fn begin(&mut self, step: usize, now: Deeds) {
        self.step = step;
        self.start = now;
        self.last = now;
        self.age = 0.0;
        self.done = None;
    }

    fn advance(&mut self, now: Deeds) {
        let next = self.interrupted.take().unwrap_or(self.step + 1);
        self.begin(next, now);
    }

    fn observe(&mut self, now: Deeds, delta: f32) {
        let Some(step) = self.step() else { return };
        self.age += delta;
        if self.done.is_none() && step == Step::Shop && !now.in_shop && now.items == 0 {
            self.owes_shop = true;
            self.advance(now);
            return;
        }
        let moved = now.at.distance(self.last.at);
        // A recall or a respawn is a jump, not a walk.
        if moved < 3.0 {
            self.walked += moved;
        }
        let spent = self.last.mana - now.mana;
        // The reminder to go home comes before the shop when that is still owed.
        if self.owes_shop && self.done.is_none() && now.in_shop && step.reading_time().is_some() {
            self.owes_shop = false;
            if now.items == 0 {
                self.interrupted = Some(self.step);
                self.begin(1, now);
                return;
            }
        }
        let finished = match step {
            Step::Move => self.walked >= WALK,
            Step::Shop => now.items > 0,
            Step::Attack => now.actions > self.start.actions,
            Step::Skill => spent >= 4.0,
            Step::Upgrade => now.ranks > self.start.ranks,
            Step::Recall | Step::Win => step.reading_time().is_some_and(|time| self.age >= time),
        };
        self.last = now;
        match &mut self.done {
            Some(left) => {
                *left -= delta;
                if *left <= 0.0 {
                    self.advance(now);
                }
            }
            None if finished => {
                self.done = Some(if step.reading_time().is_some() {
                    0.0
                } else {
                    PRAISE
                });
            }
            None => {}
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum TutorialAction {
    Skip,
    Back,
    Next,
    SkipCoach,
}

#[derive(Component)]
struct PagesRoot;
#[derive(Component)]
struct CoachRoot;

pub(crate) struct TutorialPlugin;
impl Plugin for TutorialPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Tutorial>()
            .add_ui_action::<TutorialAction>()
            .add_systems(
                Update,
                (introduce, press, draw_pages, coach, draw_coach)
                    .chain()
                    .after(crate::ui::UiSet::Dispatch)
                    .in_set(crate::input_context::InputContextSet::Modal),
            );
    }
}

/// Opens the pages once, when the home screen is in front for the first time.
fn introduce(
    screen: Option<Res<State<AppScreen>>>,
    modals: Option<Res<ModalStack>>,
    tips: Option<Res<BeginnerTips>>,
    mut tutorial: ResMut<Tutorial>,
) {
    #[cfg(feature = "qa")]
    if let Some(page) = std::env::var("GRIETA_TUTORIAL_PAGE")
        .ok()
        .and_then(|page| page.parse::<usize>().ok())
    {
        if tutorial.page != Some(page) {
            tutorial.page = Some(page.min(PAGES.len() - 1));
        }
        return;
    }
    if tutorial.is_open()
        || !crate::session_config::offline_only()
        || tips.is_none_or(|tips| !tips.enabled || tips.introduced)
        || screen.is_none_or(|screen| *screen.get() != AppScreen::Home)
        || modals.is_some_and(|modals| modals.is_open())
    {
        return;
    }
    tutorial.open();
}

fn press(
    mut activated: MessageReader<Activated<TutorialAction>>,
    mut back: crate::ui::BackInput,
    mut tutorial: ResMut<Tutorial>,
    tips: Option<ResMut<BeginnerTips>>,
) {
    let mut close = false;
    let mut skip_coach = false;
    for Activated { action, .. } in activated.read() {
        let page = tutorial.page.unwrap_or_default();
        match action {
            TutorialAction::Skip => close = true,
            TutorialAction::Back => tutorial.page = Some(page.saturating_sub(1)),
            TutorialAction::Next if page + 1 < PAGES.len() => tutorial.page = Some(page + 1),
            TutorialAction::Next => close = true,
            TutorialAction::SkipCoach => skip_coach = true,
        }
    }
    if tutorial.is_open() && back.just_pressed() {
        back.consume();
        match tutorial.page {
            Some(page) if page > 0 => tutorial.page = Some(page - 1),
            _ => close = true,
        }
    }
    if !close && !skip_coach {
        return;
    }
    if let Some(mut tips) = tips {
        if close {
            tips.introduced = true;
            // Read again from the home screen: the next match coaches again.
            tips.coached = false;
        }
        if skip_coach {
            tips.coached = true;
        }
    }
    if close {
        tutorial.page = None;
    }
    if skip_coach {
        tutorial.coach = None;
    }
}

fn form(mobile: Option<&MobileControls>) -> Form {
    if mobile.is_some_and(|mobile| mobile.enabled) {
        Form::Phone
    } else {
        Form::Desktop
    }
}

fn draw_pages(
    mut commands: Commands,
    server: Res<AssetServer>,
    tutorial: Res<Tutorial>,
    mobile: Option<Res<MobileControls>>,
    roots: Query<Entity, With<PagesRoot>>,
    mut drawn: Local<Option<usize>>,
    mut kept: Local<Vec<Handle<Image>>>,
) {
    if *drawn == tutorial.page {
        return;
    }
    *drawn = tutorial.page;
    for root in &roots {
        commands.entity(root).despawn();
    }
    let Some(page) = tutorial.page else {
        kept.clear();
        return;
    };
    let picture = |index: usize| {
        server.load::<Image>(format!("tutorial/{}.jpg", PAGES[index].0)) // i18n-allow: path
    };
    // The next picture is ready before its page is turned.
    *kept = (page..(page + 2).min(PAGES.len())).map(picture).collect();
    let form = form(mobile.as_deref());
    let safe = mobile
        .as_ref()
        .filter(|mobile| mobile.enabled)
        .map(|mobile| mobile.safe)
        .unwrap_or_default();
    let margin = space::S12;
    let (_, title, body) = PAGES[page];
    commands
        .spawn((
            Node {
                position_type: PositionType::Absolute,
                width: Val::Percent(100.0),
                height: Val::Percent(100.0),
                padding: UiRect {
                    left: Val::Px(safe.left + margin),
                    right: Val::Px(safe.right + margin),
                    top: Val::Px(safe.top + margin),
                    bottom: Val::Px(safe.bottom + margin),
                },
                justify_content: JustifyContent::Center,
                align_items: AlignItems::Center,
                ..default()
            },
            BackgroundColor(color::BG_BASE),
            GlobalZIndex(ModalId::Tutorial.layer()),
            ModalRoot(ModalId::Tutorial),
            PagesRoot,
            Name::new("TutorialPages"),
        ))
        .with_children(|root| {
            root.spawn((
                Node {
                    width: Val::Percent(100.0),
                    height: Val::Percent(100.0),
                    max_width: Val::Px(1120.0),
                    max_height: Val::Px(560.0),
                    column_gap: Val::Px(space::S16),
                    ..default()
                },
                Name::new("TutorialPage"),
            ))
            .with_children(|row| {
                row.spawn((
                    Node {
                        width: Val::Percent(54.0),
                        height: Val::Percent(100.0),
                        border: UiRect::all(Val::Px(border::HAIRLINE)),
                        border_radius: BorderRadius::all(Val::Px(radius::LG)),
                        overflow: Overflow::clip(),
                        flex_shrink: 0.0,
                        justify_content: JustifyContent::Center,
                        align_items: AlignItems::Center,
                        ..default()
                    },
                    BackgroundColor(color::BG_BASE),
                    BorderColor::all(color::GOLD_600),
                    Name::new("TutorialPicture"),
                ))
                .with_children(|frame| {
                    frame.spawn((
                        Node {
                            max_width: Val::Percent(100.0),
                            max_height: Val::Percent(100.0),
                            ..default()
                        },
                        ImageNode::new(picture(page)),
                        Pickable::IGNORE,
                    ));
                });
                row.spawn(Node {
                    flex_direction: FlexDirection::Column,
                    flex_grow: 1.0,
                    flex_basis: Val::Px(0.0),
                    min_width: Val::Px(0.0),
                    row_gap: Val::Px(space::S8),
                    ..default()
                })
                .with_children(|column| {
                    column.spawn((
                        Localized::with_args(
                            "tutorial.progress",
                            [("page", &(page + 1)), ("total", &PAGES.len())],
                        )
                        .into_text(),
                        theme::role_text(TextRole::Eyebrow),
                        TextColor(color::TEXT_SECONDARY),
                    ));
                    column.spawn((
                        Localized::new(title).into_text(),
                        theme::role_text(TextRole::Heading),
                        TextColor(color::TEXT_GOLD),
                        Name::new("TutorialTitle"),
                    ));
                    column.spawn((
                        Localized::new(body).into_text(),
                        theme::styled_text(TextStyle::new(TextRole::Body).sized(READING_SIZE)),
                        TextColor(color::TEXT_PRIMARY),
                        Name::new("TutorialBody"),
                    ));
                    column.spawn(Node {
                        flex_grow: 1.0,
                        ..default()
                    });
                    buttons(column, page, form);
                });
            });
        });
}

fn buttons(column: &mut ChildSpawnerCommands, page: usize, form: Form) {
    let last = page + 1 == PAGES.len();
    column
        .spawn(Node {
            column_gap: Val::Px(space::S8),
            align_items: AlignItems::Center,
            flex_shrink: 0.0,
            ..default()
        })
        .with_children(|row| {
            let mut add = |label: &'static str, kind, action, id: &'static str, grow: f32| {
                let node = Node {
                    flex_grow: grow,
                    flex_basis: Val::Px(0.0),
                    min_width: Val::Px(0.0),
                    ..button_node(ButtonSize::Regular, kind, form)
                };
                spawn_button(
                    row,
                    node,
                    Localized::new(label),
                    TextStyle::new(TextRole::Button),
                    kind,
                    None,
                    action,
                    TestId::new(id),
                    (),
                );
            };
            if page > 0 {
                add(
                    "common.back",
                    ButtonKind::Secondary,
                    TutorialAction::Back,
                    "TutorialBack",
                    1.0,
                );
            }
            if !last {
                add(
                    "tutorial.skip",
                    ButtonKind::Secondary,
                    TutorialAction::Skip,
                    "TutorialSkip",
                    1.0,
                );
            }
            add(
                if last {
                    "tutorial.begin"
                } else {
                    "tutorial.next"
                },
                ButtonKind::Primary,
                TutorialAction::Next,
                "TutorialNext",
                1.4,
            );
        });
}

type Hero = (
    &'static Transform,
    &'static CombatStats,
    Option<&'static PlayerActionFacing>,
    Option<&'static PlayerProgression>,
    Option<&'static PlayerEquipment>,
);

fn coach(
    time: Res<Time<Real>>,
    screen: Option<Res<State<AppScreen>>>,
    session: Option<Res<ClientSession>>,
    modals: Option<Res<ModalStack>>,
    tips: Option<ResMut<BeginnerTips>>,
    heroes: Query<Hero, With<Player>>,
    mut tutorial: ResMut<Tutorial>,
) {
    let Some(mut tips) = tips else { return };
    let wanted = crate::session_config::offline_only()
        && tips.enabled
        && !tips.coached
        && screen.is_some_and(|screen| *screen.get() == AppScreen::InMatch)
        && session.is_some_and(|session| session.is_offline() && session.join_confirmed());
    let hero = heroes.iter().next();
    let (true, Some((at, stats, facing, progress, equipment))) = (wanted, hero) else {
        if tutorial.coach.is_some() && !wanted {
            tutorial.coach = None;
        }
        return;
    };
    let now = Deeds {
        at: at.translation.xz(),
        actions: facing.map_or(0, |facing| facing.sequence),
        mana: stats.mana,
        ranks: progress.map_or(0, |progress| {
            progress.ranks.iter().copied().map(u32::from).sum()
        }),
        items: equipment.map_or(0, |equipment| equipment.inventory.len()),
        in_shop: equipment.is_some_and(|equipment| equipment.shop_available),
    };
    if tutorial.coach.is_none() {
        tutorial.coach = Some(Coach::new(now));
    }
    // Reading time does not run behind an open menu.
    let delta = if modals.is_some_and(|modals| modals.is_open()) {
        0.0
    } else {
        time.delta_secs().min(0.25)
    };
    let Some(coach) = tutorial.coach.as_mut() else {
        return;
    };
    coach.observe(now, delta);
    if coach.step().is_none() {
        tutorial.coach = None;
        tips.coached = true;
    }
}

fn draw_coach(
    mut commands: Commands,
    tutorial: Res<Tutorial>,
    mobile: Option<Res<MobileControls>>,
    modals: Option<Res<ModalStack>>,
    roots: Query<Entity, With<CoachRoot>>,
    mut drawn: Local<Option<(usize, bool)>>,
) {
    let hidden = modals.is_some_and(|modals| modals.is_open());
    let wanted = tutorial
        .coach
        .as_ref()
        .filter(|coach| !hidden && coach.step().is_some())
        .map(|coach| (coach.step, coach.done.is_some()));
    if *drawn == wanted {
        return;
    }
    *drawn = wanted;
    for root in &roots {
        commands.entity(root).despawn();
    }
    let Some((index, done)) = wanted else { return };
    let (icon, title, body) = Step::ALL[index].text();
    let top = mobile
        .as_ref()
        .filter(|mobile| mobile.enabled)
        .map_or(84.0, |mobile| mobile.safe.top + COACH_TOP);
    commands
        .spawn((
            Node {
                position_type: PositionType::Absolute,
                top: Val::Px(top),
                width: Val::Percent(100.0),
                justify_content: JustifyContent::Center,
                ..default()
            },
            GlobalZIndex(58),
            Pickable::IGNORE,
            CoachRoot,
            Name::new("TutorialCoach"),
        ))
        .with_children(|root| {
            root.spawn((
                Node {
                    width: Val::Px(COACH_WIDTH),
                    padding: UiRect::all(Val::Px(space::S8)),
                    column_gap: Val::Px(space::S8),
                    align_items: AlignItems::Center,
                    border: UiRect::all(Val::Px(border::HAIRLINE)),
                    border_radius: BorderRadius::all(Val::Px(radius::MD)),
                    ..default()
                },
                BackgroundColor(color::SURFACE_1.with_alpha(0.86)),
                BorderColor::all(if done {
                    color::EMERALD_400
                } else {
                    color::GOLD_500
                }),
                Pickable::IGNORE,
            ))
            .with_children(|card| {
                let (icon, tint) = if done {
                    (Icon::NavCheck, color::EMERALD_300)
                } else {
                    (icon, color::GOLD_300)
                };
                card.spawn(icon_node(icon, 28.0, tint));
                card.spawn((
                    Node {
                        flex_direction: FlexDirection::Column,
                        flex_grow: 1.0,
                        flex_basis: Val::Px(0.0),
                        min_width: Val::Px(0.0),
                        ..default()
                    },
                    Pickable::IGNORE,
                ))
                .with_children(|texts| {
                    texts.spawn((
                        Localized::with_args(
                            "tutorial.step.heading",
                            [
                                ("step", &(index + 1) as &dyn std::fmt::Display),
                                ("total", &Step::ALL.len()),
                                ("title", &crate::i18n::tr(title)),
                            ],
                        )
                        .into_text(),
                        theme::role_text(TextRole::Label),
                        TextColor(color::TEXT_GOLD),
                        Pickable::IGNORE,
                    ));
                    texts.spawn((
                        Localized::new(if done { "tutorial.step.done" } else { body }).into_text(),
                        theme::role_text(TextRole::Caption),
                        TextColor(color::TEXT_PRIMARY),
                        Pickable::IGNORE,
                    ));
                });
                spawn_button(
                    card,
                    Node {
                        width: Val::Px(64.0),
                        min_width: Val::Px(64.0),
                        padding: UiRect::ZERO,
                        ..button_node(ButtonSize::Regular, ButtonKind::Secondary, Form::Phone)
                    },
                    Localized::new("tutorial.skip"),
                    TextStyle::new(TextRole::Label),
                    ButtonKind::Secondary,
                    None,
                    TutorialAction::SkipCoach,
                    TestId::new("TutorialSkipCoach"),
                    (),
                );
            });
        });
}

/// The pages have room: larger than body text, to be read at arm's length.
const READING_SIZE: Metric = Metric::new(17.0, 17.0);
/// Under the phone's top strip, clear of the thumbs.
const COACH_TOP: f32 = 52.0;
const COACH_WIDTH: f32 = 330.0;

#[cfg(test)]
mod tests {
    use super::*;

    fn run(coach: &mut Coach, now: Deeds, seconds: f32) {
        for _ in 0..(seconds / 0.1) as usize {
            coach.observe(now, 0.1);
        }
    }

    #[test]
    fn each_step_waits_for_its_own_deed() {
        let mut now = Deeds {
            mana: 100.0,
            ranks: 4,
            ..default()
        };
        let mut coach = Coach::new(now);
        run(&mut coach, now, 5.0);
        assert_eq!(coach.step(), Some(Step::Move));
        // A teleport is not a walk.
        now.at.x += 90.0;
        run(&mut coach, now, 5.0);
        assert_eq!(coach.step(), Some(Step::Move));
        for _ in 0..5 {
            now.at.x += 1.0;
            run(&mut coach, now, 0.1);
        }
        run(&mut coach, now, 2.0);
        assert_eq!(coach.step(), Some(Step::Attack));
        // Home again at the reminder: buy, then go on from there.
        coach.begin(5, now);
        now.in_shop = true;
        run(&mut coach, now, 2.0);
        assert_eq!(coach.step(), Some(Step::Shop));
        now.items = 1;
        run(&mut coach, now, 2.0);
        assert_eq!(coach.step(), Some(Step::Recall));
        coach.begin(2, now);
        now.actions += 1;
        run(&mut coach, now, 2.0);
        assert_eq!(coach.step(), Some(Step::Skill));
        now.mana -= 20.0;
        run(&mut coach, now, 2.0);
        assert_eq!(coach.step(), Some(Step::Upgrade));
        now.ranks += 1;
        run(&mut coach, now, 2.0);
        assert_eq!(coach.step(), Some(Step::Recall));
        run(&mut coach, now, 22.0);
        assert_eq!(coach.step(), None);
    }

    #[test]
    fn every_page_has_its_picture() {
        for (name, ..) in PAGES {
            let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
                .join(format!("assets/tutorial/{name}.jpg"));
            assert!(path.is_file(), "{}", path.display());
        }
    }
}
