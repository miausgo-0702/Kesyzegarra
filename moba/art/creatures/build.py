"""build.py <upscaled sheet> <out dir> [names...]: write one GLB per creature."""
import os
import sys
import cv2
from figures import FIGURES

sheet, out = cv2.imread(sys.argv[1]), sys.argv[2]
os.makedirs(out, exist_ok=True)
for name in sys.argv[3:] or FIGURES:
    FIGURES[name](sheet).build().finish(f"{out}/{name}.glb")
