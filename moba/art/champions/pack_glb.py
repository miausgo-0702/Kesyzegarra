"""System Python: npz + baked PNGs -> VRM 1.0 GLB with JPEG textures."""
import sys, json, io, struct, os
import numpy as np
from PIL import Image
AUTHOR = "Grieta Eterna"  # designs: the turnaround sheets supplied by the project owner
def pack(src, slug, dst, alb=2048, other=1024, emi=512):
    d = np.load(f"{src}/{slug}.npz"); chains = json.loads(str(d["chains"])); title = str(d["title"]); names = [str(x) for x in d["names"]]; par = d["par"]
    # Blender (x, y, z), facing +Y -> glTF (x, z, -y), facing -Z
    g = lambda v: np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1).astype(np.float32)
    pos, nrm = g(d["pos"]), g(d["nrm"]); tan = np.concatenate([g(d["tan"][:, :3]), d["tan"][:, 3:]], 1).astype(np.float32); uv = d["uv"].astype(np.float32); uv = np.stack([uv[:, 0], 1-uv[:, 1]], 1)
    nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-9); t = np.linalg.norm(tan[:, :3], axis=1, keepdims=True); bad = t[:, 0] < 1e-5; tan[bad, :3] = np.cross(nrm[bad], [.31, .95, .1]); tan[:, :3] /= np.maximum(np.linalg.norm(tan[:, :3], axis=1, keepdims=True), 1e-9)
    w = d["w"]; top = np.argsort(-w, 1)[:, :4]; tw = np.take_along_axis(w, top, 1); tw = np.where(tw < .01, 0, tw); tw /= tw.sum(1, keepdims=True); top = np.where(tw > 0, top, 0)
    q = np.concatenate([np.round(pos*2e4), np.round(nrm*200), np.round(uv*8192), np.sign(tan[:, 3:])], 1).astype(np.int32)
    _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); order = np.argsort(first); rank = np.empty_like(order); rank[order] = np.arange(len(order)); idx = rank[inv]; first = first[order]
    pos, nrm, tan, uv, top, tw = (a[first] for a in (pos, nrm, tan, uv, top, tw.astype(np.float32)))
    tri = idx.reshape(-1, 3); tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
    J = g(d["J"]); blob = bytearray(); views, acc = [], []
    def view(b, target=None):
        while len(blob) % 4: blob.append(0)
        views.append({k: v for k, v in dict(buffer=0, byteOffset=len(blob), byteLength=len(b), target=target).items() if v is not None}); blob.extend(b); return len(views)-1
    def accessor(a, ct, ty, target=None, mm=False, normalized=False):
        x = dict(bufferView=view(a.tobytes(), target), componentType=ct, count=len(a), type=ty)
        if mm: x.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        if normalized: x["normalized"] = True
        acc.append(x); return len(acc)-1
    attrs = dict(POSITION=accessor(pos, 5126, "VEC3", 34962, True), NORMAL=accessor(nrm, 5126, "VEC3", 34962), TANGENT=accessor(tan, 5126, "VEC4", 34962), TEXCOORD_0=accessor(uv, 5126, "VEC2", 34962),
                 JOINTS_0=accessor(top.astype(np.uint8), 5121, "VEC4", 34962), WEIGHTS_0=accessor(tw, 5126, "VEC4", 34962))
    ind = accessor(tri.astype(np.uint16 if len(pos) < 65535 else np.uint32).ravel(), 5123 if len(pos) < 65535 else 5125, "SCALAR", 34963)
    ibm = np.tile(np.eye(4, dtype=np.float32), (len(J), 1, 1)); ibm[:, 3, :3] = -J
    ib = accessor(ibm.reshape(-1, 16), 5126, "MAT4")
    images = []
    # Fill the gutters from the nearest island, so mip levels never pull in black
    raw = {k: np.array(Image.open(f"{src}/{slug}_{k}.png").convert("RGB")) for k in ("albedo", "orm", "normal", "emissive")}
    from scipy import ndimage; void = (raw["albedo"].max(-1) == 0) & (raw["orm"].max(-1) == 0); near = ndimage.distance_transform_edt(void, return_distances=False, return_indices=True); raw = {k: v[near[0], near[1]] if v.shape[:2] == void.shape else v for k, v in raw.items()}
    for what, sz, ql in (("albedo", alb, 90), ("orm", other, 86), ("normal", other, 92), ("emissive", emi, 90)):
        im = Image.fromarray(raw[what]).resize((sz, sz), Image.LANCZOS); b = io.BytesIO(); im.save(b, "JPEG", quality=ql, optimize=True, subsampling=0 if what != "orm" else 2); images.append(dict(name=what, mimeType="image/jpeg", bufferView=view(b.getvalue())))
    nodes = []; locks = json.loads(str(d["locks"])) if "locks" in d else {}
    for i, n in enumerate(names):
        t = J[i]-(J[par[i]] if par[i] >= 0 else 0); nodes.append(dict(name=n, translation=[float(x) for x in t])); ch = [int(k) for k in range(len(names)) if par[k] == i]
        if ch: nodes[-1]["children"] = ch
    for n, q in locks.items(): nodes[names.index(n)]["extras"] = dict(heldPoseV1=q)
    nodes.append(dict(name=f"{title} body", mesh=0, skin=0)); k = len(names); cl = []
    base = 52
    for ch in chains: cl.append(dict(name=ch["name"], nodes=list(range(base, base+ch["count"])))); base += ch["count"]
    doc = dict(asset=dict(version="2.0", generator="Grieta Eterna sheet champion builder"), scene=0, scenes=[dict(name=title, nodes=[0, k])], nodes=nodes,
        skins=[dict(joints=list(range(k)), skeleton=0, inverseBindMatrices=ib, extras=dict(clothChainsV1=cl))], meshes=[dict(name=f"{title} model", primitives=[dict(attributes=attrs, indices=ind, material=0)])],
        materials=[dict(name=f"{title} | hand painted", doubleSided=False, pbrMetallicRoughness=dict(baseColorTexture=dict(index=0), metallicRoughnessTexture=dict(index=1), metallicFactor=1.0, roughnessFactor=1.0),
            occlusionTexture=dict(index=1, strength=.8), normalTexture=dict(index=2, scale=1.0), emissiveTexture=dict(index=3), emissiveFactor=[1, 1, 1], extensions=dict(KHR_materials_emissive_strength=dict(emissiveStrength=3.2)))],
        textures=[dict(source=i, sampler=0) for i in range(4)], samplers=[dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071)], images=images, accessors=acc, bufferViews=views,
        extensionsUsed=["VRMC_vrm", "KHR_materials_emissive_strength"],
        extensions=dict(VRMC_vrm=dict(specVersion="1.0", meta=dict(name=title, version="1.0", authors=[AUTHOR], licenseUrl="https://vrm.dev/licenses/1.0/", avatarPermission="everyone", modification="allowModificationRedistribution", references=["MakeHuman base mesh, CC0 1.0"]),
            humanoid=dict(humanBones={n: dict(node=i) for i, n in enumerate(names[:52])}))))
    while len(blob) % 4: blob.append(0)
    doc["buffers"] = [dict(byteLength=len(blob))]; js = json.dumps(doc, separators=(",", ":")).encode(); js += b" "*(-len(js) % 4)
    open(dst, "wb").write(struct.pack("<4sII", b"glTF", 2, 28+len(js)+len(blob))+struct.pack("<II", len(js), 0x4E4F534A)+js+struct.pack("<II", len(blob), 0x004E4942)+bytes(blob))
    print(slug, os.path.getsize(dst)//1024, "KB", len(pos), "verts", len(tri), "tris", len(names), "joints")
if __name__ == "__main__": pack(*sys.argv[1:4])
