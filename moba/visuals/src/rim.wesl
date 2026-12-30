// Additive second skin: coloured rim light, warm light scattered through thin
// edges and a soft key wrap. It never darkens the authored surface.
import bevy_pbr::render::{
    forward_io::VertexOutput,
    mesh_functions,
    mesh_view_bindings::{view, lights},
};

struct Rim { strength: f32, power: f32, scatter: f32, pad: f32 }
@group(constants::MATERIAL_BIND_GROUP) @binding(0) var<uniform> rim: Rim;

@fragment
fn fragment(in: VertexOutput) -> @location(0) vec4<f32> {
    let tag = mesh_functions::get_tag(in.instance_index);
    let rgb = vec3(f32(tag & 255u), f32((tag >> 8u) & 255u), f32((tag >> 16u) & 255u)) / 255.0;
    let n = normalize(in.world_normal);
    let v = normalize(view.world_position - in.world_position.xyz);
    let edge = 1.0 - clamp(dot(n, v), 0.0, 1.0);
    var sun = vec3(0.4, 0.8, 0.4);
    if lights.n_directional_lights > 0u { sun = lights.directional_lights[0].direction_to_light; }
    // Rim comes from behind and above, away from the key light.
    let back = clamp(dot(n, normalize(vec3(-sun.x, 0.55, -sun.z))) * 0.65 + 0.45, 0.0, 1.0);
    let fresnel = pow(edge, rim.power) * back;
    let through = pow(edge, 2.0) * pow(clamp(dot(n, sun) * 0.5 + 0.5, 0.0, 1.0), 3.0);
    // Skin and cloth let light through; the dimly tagged creatures are stone.
    let skin = step(0.6, max(rgb.r, max(rgb.g, rgb.b)));
    let color = rgb * rgb * fresnel * rim.strength + vec3(1.0, 0.38, 0.20) * through * rim.scatter * skin;
    return vec4(color, 0.0);
}
