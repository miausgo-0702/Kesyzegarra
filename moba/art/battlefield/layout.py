"""Everything measured on the owner's map painting, in painting pixels.

Pixels refer to the painting shown 1932 px wide. The drawing repeats itself
under a half turn, so only one of each pair is listed. World axes follow the
game camera, which looks along +X with +Z to its right: up in the painting is
+X and right is +Z.
"""
import numpy as np

VIEW = 1932.0
CENTRE = np.array([966.0, 968.0])
PX_PER_M = 8.94
# The camera's pitch: a metre of height covers this many metres of ground.
LEAN = 20.4 / 23.8


def world(p):
    p = np.asarray(p, float)
    return np.stack([(CENTRE[1] - p[..., 1]) / PX_PER_M, (p[..., 0] - CENTRE[0]) / PX_PER_M], -1)


def pixel(x, y, z):
    """Painting pixel that draws a world point."""
    return np.stack([CENTRE[0] + PX_PER_M * np.asarray(z), CENTRE[1] - PX_PER_M * (np.asarray(x) + LEAN * np.asarray(y))], -1)


def turn(p):
    return 2 * CENTRE - np.asarray(p, float)


# name, kind, height in metres, half width in px, polylines along the drawn mass
HALF = [
    ("river-head", "wall", 1.25, 9, [[(322, 668), (318, 610), (328, 560), (340, 537), (358, 505), (380, 480), (425, 437), (468, 392), (500, 372)]]),
    ("reeds-west", "bush", 2.2, 21, [[(342, 612), (343, 655)], [(390, 522), (390, 523)], [(423, 557), (423, 558)]]),
    ("river-east-head", "bush", 2.9, 24, [[(518, 372), (520, 405), (518, 440), (548, 438), (577, 468)]]),
    ("sapling-a", "bush", 1.4, 12, [[(593, 518), (593, 519)]]),
    ("sapling-b", "bush", 1.6, 14, [[(618, 500), (618, 501)]]),
    ("river-west", "bush", 2.4, 19, [[(478, 670), (487, 705)]]),
    ("north-ridge", "rock", 2.6, 24, [[(602, 345), (650, 338), (690, 348), (725, 372), (755, 362), (785, 340), (830, 330), (870, 328)]]),
    ("north-hook", "rock", 2.6, 20, [[(655, 440), (710, 455), (755, 470), (800, 483), (840, 470), (880, 460), (915, 440), (908, 405)]]),
    ("pit", "rock", 3.3, 22, [[(587, 632), (588, 590), (610, 555), (660, 530), (710, 540), (750, 572), (770, 612), (765, 650), (745, 685), (710, 710), (685, 715)]]),
    ("pit-grove", "bush", 2.6, 20, [[(762, 715), (787, 700), (815, 720)]]),
    ("north-crescent", "rock", 2.7, 25, [[(950, 335), (990, 352), (1015, 370), (1055, 372), (1080, 345)]]),
    ("north-thicket", "bush", 2.7, 22, [[(1020, 480), (1018, 510), (1055, 505), (1085, 555), (1075, 590), (1067, 612)]]),
    ("camp-ring", "rock", 2.6, 20, [[(895, 530), (865, 560), (852, 590), (865, 625), (900, 650), (940, 645), (975, 625), (990, 588)]]),
    ("gate-grove", "bush", 2.9, 22, [[(1165, 350), (1160, 405), (1135, 440), (1185, 460), (1160, 505), (1195, 520), (1180, 560), (1205, 585), (1160, 618), (1132, 645)]]),
    ("gate-grove-wall", "wall", 1.25, 9, [[(1150, 328), (1190, 328), (1188, 440)], [(1205, 530), (1238, 582), (1150, 672)]]),
    ("mid-grove-north", "bush", 2.6, 24, [[(962, 745), (1010, 772), (1045, 742), (1070, 717)]]),
    ("mid-wall-north", "wall", 1.25, 9, [[(1100, 725), (1020, 808)]]),
    ("river-foot", "wall", 1.25, 9, [[(860, 962), (960, 862)]]),
    ("river-foot-grove", "bush", 2.0, 17, [[(903, 815), (935, 845)]]),
    ("river-bank-grove", "rock", 2.4, 22, [[(690, 880), (745, 878), (780, 895), (805, 922), (838, 948)]]),
    ("west-hook", "rock", 2.7, 21, [[(330, 755), (320, 810), (328, 862), (360, 895), (405, 905), (422, 908)]]),
    ("west-spur", "rock", 2.7, 20, [[(420, 698), (425, 740), (415, 780), (435, 808), (470, 832), (432, 842)]]),
    ("west-bend", "rock", 2.8, 22, [[(560, 785), (620, 808), (580, 832), (600, 880), (622, 922), (595, 942), (560, 952), (500, 945)]]),
    ("east-grove-wall", "wall", 1.25, 9, [[(1525, 752), (1605, 752), (1606, 830)]]),
    ("east-grove", "bush", 2.7, 22, [[(1542, 782), (1580, 790), (1590, 835), (1565, 865), (1570, 920), (1595, 955)]]),
    ("east-ridge-wall", "wall", 1.25, 9, [[(1277, 765), (1353, 693), (1460, 740)]]),
    ("east-ridge", "rock", 2.7, 21, [[(1312, 772), (1345, 745), (1375, 738), (1410, 752), (1445, 765), (1440, 795), (1475, 850), (1488, 890), (1485, 922)]]),
    ("east-ring", "rock", 2.6, 18, [[(1360, 835), (1325, 852), (1320, 880), (1325, 915), (1365, 932), (1400, 925), (1425, 908)]]),
    ("mid-wall-east", "wall", 1.25, 9, [[(1135, 910), (1232, 815), (1260, 842)]]),
    ("mid-grove-east", "bush", 2.6, 21, [[(1235, 850), (1215, 880), (1185, 897), (1168, 920), (1215, 922), (1190, 952)]]),
    # Outer wall and the blue fortress; the half turn gives the red one.
    ("rampart-west", "wall", 1.25, 9, [[(190, 1235), (190, 1028), (190, 625), (200, 520), (228, 435), (268, 362)]]),
    ("rampart-north", "wall", 1.25, 9, [[(360, 272), (440, 228), (525, 203), (625, 190), (965, 192), (1240, 190)]]),
    ("fort-corner-a", "fort", 1.8, 20, [[(172, 1300), (205, 1265)]]),
    ("fort-north", "fort", 1.6, 13, [[(318, 1268), (439, 1274), (536, 1319)]]),
    ("fort-east", "fort", 1.6, 13, [[(610, 1391), (656, 1490), (661, 1620)]]),
    ("fort-corner-b", "fort", 1.8, 20, [[(632, 1768), (668, 1732)]]),
    ("fort-west", "fort", 1.6, 13, [[(176, 1310), (176, 1454), (176, 1630)]]),
    ("fort-south", "fort", 1.6, 13, [[(304, 1758), (485, 1757), (630, 1757)]]),
]
# Square posts and round turrets that stand along the walls: centre, half size.
POSTS = {
    "wall": [(340, 537, 15), (380, 480, 16), (468, 392, 15), (1150, 328, 11), (1190, 328, 12), (1238, 582, 14), (1150, 672, 13), (1100, 725, 14), (1020, 808, 14),
             (860, 962, 16), (960, 862, 16), (1530, 752, 11), (1604, 752, 12), (1277, 765, 13), (1353, 693, 14), (1460, 740, 12), (1135, 910, 13), (1232, 815, 14),
             (190, 625, 18), (190, 1028, 18), (268, 362, 21), (360, 272, 21), (625, 190, 19), (965, 192, 19)],
    "fort": [(318, 1268, 19), (439, 1274, 18), (536, 1319, 18), (610, 1391, 18), (656, 1490, 17), (661, 1620, 18), (485, 1757, 21), (176, 1454, 21), (304, 1758, 23), (176, 1630, 23)],
}
# Barriers with nothing standing on them: the closed roads out and the fountain.
BARRIERS = [("north-road", [(262, 372), (290, 318), (322, 288), (368, 268)], 6), ("fountain", [(182, 1640), (230, 1650), (290, 1712), (300, 1750)], 10)]
RIVER = [[(425, 440), (520, 560), (560, 660), (640, 745), (740, 800), (840, 850), (912, 915)]]
NEXUS = (328, 1603)
FOUNTAIN = (215, 1725)
# Blue-side towers by (lane, tier); lanes follow the game's axes.
TOWERS = {("bot", 0): (245, 625), ("bot", 1): (275, 1040), ("bot", 2): (262, 1418), ("mid", 0): (815, 1117), ("mid", 1): (482, 1450), ("top", 0): (1310, 1688), ("top", 1): (907, 1661), ("top", 2): (512, 1670)}
SENTINELS = [(377, 1335), (595, 1560)]
PADS = [(265, 1330), (597, 1675)]
CAMPS = [(377, 840), (543, 903), (556, 1055), (912, 583), (833, 403)]
PITS = [(1262, 1310), (670, 628)]
# Tall grass: hiding places, centre and radius.
GRASS = [(402, 612, 24), (1028, 678, 20), (1262, 962, 18), (845, 432, 17)]


def structures():
    """Drawn buildings: (name, kind, height, body radius, side, centre)."""
    for (lane, tier), c in TOWERS.items():
        other = {"top": "bot", "bot": "top", "mid": "mid"}[lane]
        shape = "pillar" if tier < 2 and not (lane == "mid" and tier == 1) else "hearth" if lane == "mid" else "bastion"
        yield f"{lane}_green_{rank(lane, tier)}", shape, "green", np.array(c, float)
        yield f"{other}_blue_{rank(lane, tier)}", shape, "blue", turn(c)
    yield "base_green", "nexus", "green", np.array(NEXUS, float)
    yield "base_blue", "nexus", "blue", turn(NEXUS)


def rank(lane, tier):
    return ("outer", "nexus" if lane == "mid" else "inner", "nexus")[tier]


# shape: (body radius in px, height in metres, clear ground radius in px)
SHAPES = {"pillar": (19, 0.9, 31), "hearth": (22, 1.5, 27), "bastion": (27, 1.7, 33), "sentinel": (28, 1.9, 34), "nexus": (63, 1.5, 68)}
