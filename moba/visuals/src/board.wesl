// The painted battlefield. The picture already holds the light, so the surface
// is unlit; actors still cast their real-time shadows on it, clouds drift over
// it, drawn crystals glow and the river moves.
import bevy_pbr::render::{
    forward_io::{Vertex, VertexOutput, FragmentOutput, decompress_vertex},
    mesh_functions,
    mesh_view_bindings::{view, globals, lights},
    mesh_view_types::DIRECTIONAL_LIGHT_FLAGS_SHADOWS_ENABLED_BIT,
    shadows::fetch_directional_shadow,
    view_transformations::position_world_to_clip,
};
@if(TONEMAP_IN_SHADER)
import bevy_core_pipeline::tonemapping::tone_mapping;

const HALF_EXTENT: f32 = 966.0 / 8.94;
const CENTRE_X: f32 = 2.0 / 8.94;

@group(constants::MATERIAL_BIND_GROUP) @binding(0) var painting: texture_2d<f32>;
@group(constants::MATERIAL_BIND_GROUP) @binding(1) var painting_sampler: sampler;
@group(constants::MATERIAL_BIND_GROUP) @binding(2) var mask_texture: texture_2d<f32>;
@group(constants::MATERIAL_BIND_GROUP) @binding(3) var mask_sampler: sampler;
@group(constants::MATERIAL_BIND_GROUP) @binding(4) var paint_texture: texture_2d<f32>;
@group(constants::MATERIAL_BIND_GROUP) @binding(5) var paint_sampler: sampler;
@group(constants::MATERIAL_BIND_GROUP) @binding(6) var reflection_texture: texture_2d<f32>;
@group(constants::MATERIAL_BIND_GROUP) @binding(7) var<uniform> params: vec4<f32>;

// uv_b: x wind sway, y inner glow.
@vertex
fn vertex(raw: Vertex) -> VertexOutput {
    var out: VertexOutput;
    let v = decompress_vertex(raw, raw.instance_index);
    let world = mesh_functions::get_world_from_local(raw.instance_index);
    var p = mesh_functions::mesh_position_local_to_world(world, vec4(v.position, 1.0));
    out.uv = vec2(0.0);
@if(VERTEX_UVS_A)
    out.uv = v.uv;
@if(VERTEX_UVS_B) {
    out.uv_b = v.uv_b;
    let t = globals.time;
    let gust = 0.6 + 0.4 * sin(t * 0.37 + p.x * 0.05 + p.z * 0.04);
    let sway = (sin(t * 1.25 + p.x * 0.31 + p.z * 0.27) + 0.4 * sin(t * 2.9 + p.x * 1.7 - p.z * 1.3)) * gust * v.uv_b.x * 0.13;
    p.x += sway * 0.6;
    p.z += sway;
    if v.uv_b.y > 0.9 {
        // Drawn flames: the tongue licks, its root stays in the bowl.
        let base = mesh_functions::mesh_position_local_to_world(world, vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        let lick = p.y * 1.7 - t * 7.0 + base.x;
        let loose = clamp(v.normal.y * 0.5 + 0.5, 0.0, 1.0);
        p.x += sin(lick) * 0.10 * loose;
        p.z += cos(lick * 1.13) * 0.12 * loose;
        p.y += sin(t * 9.0 + base.z + p.x * 3.0) * 0.07 * loose;
    }
}
    out.world_position = p;
    out.position = position_world_to_clip(p.xyz);
    out.world_normal = mesh_functions::mesh_normal_local_to_world(v.normal, raw.instance_index);
@if(VERTEX_OUTPUT_INSTANCE_INDEX)
    out.instance_index = raw.instance_index;
    return out;
}

fn line(distance: f32, half_width: f32, pixel: f32) -> f32 {
    let feather = max(pixel * 0.6, 0.006);
    return (1.0 - smoothstep(half_width - feather, half_width + feather, distance)) * min(half_width / feather, 1.0);
}

@fragment
fn fragment(in: VertexOutput) -> FragmentOutput {
    let p = in.world_position.xyz;
    var uv = in.uv;
    let plan = vec2(p.z / HALF_EXTENT, (CENTRE_X - p.x) / HALF_EXTENT) * 0.5 + 0.5;
    if params.x > 0.5 { uv = plan; }
    let t = globals.time;
    let dx = dpdx(uv);
    let dy = dpdy(uv);
    var glow = 0.0;
@if(VERTEX_UVS_B)
    glow = in.uv_b.y;

    var wet = 0.0;
    var ripple = vec2(0.0);
    var light = vec3(0.0);
    if params.x > 0.5 {
        let mask = textureSampleLevel(mask_texture, mask_sampler, plan, 0.0);
        wet = smoothstep(0.35, 0.65, mask.r);
        if wet > 0.0 {
            // Both rivers run from their fall at the wall towards the middle road.
            let along = (p.z - p.x) * 0.70710678;
            let cross = (p.x + p.z) * 0.70710678;
            let down = -sign(along);
            let fall = smoothstep(77.0, 80.5, abs(along));
            let drift = along * down - t * mix(0.95, 7.5, fall);
            let a = textureSampleLevel(paint_texture, paint_sampler, vec2(drift * 0.043, cross * 0.071), 0.0);
            let b = textureSampleLevel(paint_texture, paint_sampler, vec2(drift * 0.097 + a.r * 0.09, cross * 0.13 - t * 0.011), 0.0);
            ripple = vec2(a.g - 0.5, b.r - 0.5);
            // Stones drawn in the stream stand still and stay dry.
            let still = textureSampleGrad(painting, painting_sampler, uv, dx, dy).rgb;
            let moved = uv + vec2(a.g - 0.5, a.r - 0.5) * 0.0011 * mix(1.0, 0.6, fall);
            let there = textureSampleGrad(painting, painting_sampler, moved, dx, dy).rgb;
            wet *= smoothstep(0.015, 0.055, min(still.b - still.r, there.b - there.r));
            uv = mix(uv, moved, wet);
            let deep = smoothstep(0.10, 0.75, mask.g);
            // Thin brushed crests, as the artist drew them, sliding downstream.
            let phase = drift * 0.23 + cross * 0.40 + a.g * 2.6 + b.g * 0.9;
            let crest = line(abs(fract(phase) - 0.5), 0.022 + 0.03 * b.r, fwidth(phase)) * smoothstep(0.50, 0.68, a.a) * smoothstep(0.42, 0.62, b.g);
            let lap = line(abs(mask.g - 0.10 - 0.05 * sin(t * 0.9 + along * 0.33 + b.r * 5.0)), 0.012, fwidth(mask.g)) * smoothstep(0.40, 0.60, b.r);
            let sheet = line(abs(fract(cross * 0.62 + a.r * 0.8) - 0.5), 0.09, fwidth(cross * 0.62)) * fall * smoothstep(0.35, 0.65, b.g);
            let spray = smoothstep(80.5, 77.0, abs(along)) * smoothstep(69.0, 77.0, abs(along)) * smoothstep(0.52, 0.72, b.g + a.r * 0.25 - 0.1);
            light = vec3(0.40, 0.66, 0.74) * (crest * 0.26 * mix(1.0, 0.7, deep) + lap * 0.28 + sheet * 0.5 + spray * 0.35)
                + vec3(0.008, 0.035, 0.042) * (b.g - 0.45) * deep;
            light *= wet;
        }
    }
    var color = textureSampleGrad(painting, painting_sampler, uv, dx, dy).rgb;
    // Brush grain keeps the paint crisp when the camera is close.
    let fine = textureSample(paint_texture, paint_sampler, p.xz * 0.37 + p.y * 0.21);
    let near = 1.0 - smoothstep(0.012, 0.05, length(fwidth(p.xz)));
    color *= 1.0 + (fine.r - 0.5) * 0.16 * near * (1.0 - wet);
    color += light;

    if wet > 0.0 && params.y > 0.0 {
        let size = view.viewport.zw;
        let at = (in.position.xy - view.viewport.xy) / size + ripple * 0.03;
        let mirrored = textureSampleLevel(reflection_texture, mask_sampler, clamp(at, vec2(0.002), vec2(0.998)), 0.0).rgb;
        let facing = clamp(normalize(view.world_position - p).y, 0.0, 1.0);
        color = mix(color, mirrored, wet * params.y * (0.06 + 0.4 * pow(1.0 - facing, 3.0)));
    }

    var shade = 1.0;
    if params.x > 0.5 && lights.n_directional_lights > 0u
        && (lights.directional_lights[0].flags & DIRECTIONAL_LIGHT_FLAGS_SHADOWS_ENABLED_BIT) != 0u {
        let view_z = dot(vec4(view.view_from_world[0].z, view.view_from_world[1].z, view.view_from_world[2].z, view.view_from_world[3].z), in.world_position);
        shade = fetch_directional_shadow(0u, in.world_position, vec3(0.0, 1.0, 0.0), view_z, in.position.xy);
    }
    let cloud = textureSample(paint_texture, paint_sampler, p.xz * 0.0052 + t * vec2(0.0021, 0.0013)).a;
    let soft = 1.0 - 0.20 * smoothstep(0.55, 0.86, cloud);
    color *= mix(vec3(0.44, 0.50, 0.66), vec3(1.0), shade) * soft;

    // Saturated cyan and crimson strokes are drawn light: let bloom have them.
    let high = max(color.r, max(color.g, color.b));
    let low = min(color.r, min(color.g, color.b));
    let cyan = smoothstep(0.42, 0.95, color.b) * smoothstep(0.25, 0.6, color.b - color.r);
    let crimson = smoothstep(0.45, 0.95, color.r) * smoothstep(0.35, 0.65, color.r - max(color.g, color.b));
    let drawn = max(cyan, crimson) * (1.0 - wet) * smoothstep(0.0, 0.3, high - low);
    let pulse = 0.85 + 0.15 * sin(t * 1.7 + p.x * 0.21 + p.z * 0.17);
    color *= 1.0 + (drawn * 0.55 + glow * 0.35) * pulse;

    // Beyond the drawing the picture folds back and sinks into mist.
    let out_by = max(max(abs(plan.x - 0.5), abs(plan.y - 0.5)) - 0.5, 0.0) * 2.0 * HALF_EXTENT;
    let mist = smoothstep(-8.0, 26.0, max(abs(plan.x - 0.5), abs(plan.y - 0.5)) * 2.0 * HALF_EXTENT - HALF_EXTENT);
    color = mix(color, vec3(0.105, 0.165, 0.205), mist * 0.96 + step(26.0, out_by) * 0.0);

    // Undo the film curve that follows, so the painting keeps its own values.
    color = max(color, vec3(0.0));
    color = color * (0.80 + 0.75 * color * color);

    var out: FragmentOutput;
    out.color = vec4(color, 1.0);
@if(TONEMAP_IN_SHADER)
    out.color = tone_mapping(out.color, view.color_grading);
    return out;
}
