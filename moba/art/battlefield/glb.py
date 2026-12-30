"""Smallest possible static glTF writer: one material, one node per part."""
import json
import struct
import numpy as np


def write_glb(path, parts, material="Battlefield / painting"):
    blob, views, access, meshes, nodes = bytearray(), [], [], [], []

    def push(array, kind, ctype, target, bounds=False):
        while len(blob) % 4:
            blob.append(0)
        views.append(dict(buffer=0, byteOffset=len(blob), byteLength=array.nbytes, target=target))
        blob.extend(array.tobytes())
        a = dict(bufferView=len(views) - 1, componentType=ctype, count=len(array), type=kind)
        if bounds:
            a["min"], a["max"] = array.min(0).tolist(), array.max(0).tolist()
        access.append(a)
        return len(access) - 1

    for name, p, n, uv, sway, f in parts:
        # Second UV: x = wind sway, y = glow. Winding was built for a Y-up right-handed world.
        attributes = dict(
            POSITION=push(p.astype("<f4"), "VEC3", 5126, 34962, True), NORMAL=push(n.astype("<f4"), "VEC3", 5126, 34962),
            TEXCOORD_0=push(uv.astype("<f4"), "VEC2", 5126, 34962), TEXCOORD_1=push(sway.astype("<f4"), "VEC2", 5126, 34962))
        idx = f.astype("<u4") if len(p) > 65535 else f.astype("<u2")
        i = push(idx.reshape(-1), "SCALAR", 5125 if len(p) > 65535 else 5123, 34963)
        meshes.append(dict(name=name, primitives=[dict(attributes=attributes, indices=i, material=0)]))
        nodes.append(dict(name=name, mesh=len(meshes) - 1))
    doc = dict(asset=dict(version="2.0", generator="Grieta Eterna battlefield"), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes,
               materials=[dict(name=material, pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=1))], accessors=access, bufferViews=views, buffers=[dict(byteLength=len(blob))])
    j = json.dumps(doc, separators=(",", ":")).encode()
    j += b" " * (-len(j) % 4)
    blob += b"\0" * (-len(blob) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(j) + len(blob)) + struct.pack("<I4s", len(j), b"JSON") + j + struct.pack("<I4s", len(blob), b"BIN\0") + blob)
