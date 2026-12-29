// Hand-painted static scenery lit by a top-down bake of the whole arena.
// Bake: r = sun visibility, g = sky visibility. World space throughout, so the
// untextured blockout meshes and every instance of a prop share one material.
import bevy_pbr::render::{
    forward_io::{Vertex, VertexOutput, FragmentOutput, decompress_vertex},
    mesh_functions,
    mesh_view_bindings::{view, globals, lights},
    mesh_view_types::DIRECTIONAL_LIGHT_FLAGS_SHADOWS_ENABLED_BIT,
    pbr_fragment::pbr_input_from_standard_material,
    pbr_functions::{apply_pbr_lighting, main_pass_post_lighting_processing},
    view_transformations::position_world_to_clip,
};

struct Painted {
    half_extent: vec2<f32>, sun: f32, sky: f32,
    saturation: f32, wind: f32, leaf: f32, scale: f32,
    paint: f32, crack: f32, relief: f32, cloud: f32,
}
@group(constants::MATERIAL_BIND_GROUP) @binding(100) var<uniform> painted: Painted;
@group(constants::MATERIAL_BIND_GROUP) @binding(101) var bake_texture: texture_2d<f32>;
@group(constants::MATERIAL_BIND_GROUP) @binding(102) var bake_sampler: sampler;
@group(constants::MATERIAL_BIND_GROUP) @binding(103) var paint_texture: texture_2d<f32>;
@group(constants::MATERIAL_BIND_GROUP) @binding(104) var paint_sampler: sampler;
@group(constants::MATERIAL_BIND_GROUP) @binding(105) var relief_texture: texture_2d<f32>;

// Bevy honours a material's baked sun factor only while the light also renders a
// shadow map. Without one, take the blocked share of the sun's diffuse back out.
fn baked_sun(lit: vec3<f32>, diffuse: vec3<f32>, n: vec3<f32>, visible: f32) -> vec3<f32> {
    if lights.n_directional_lights == 0u { return lit; }
    let sun = lights.directional_lights[0];
    if (sun.flags & DIRECTIONAL_LIGHT_FLAGS_SHADOWS_ENABLED_BIT) != 0u { return lit; }
    let key = diffuse * sun.color.rgb * view.exposure * clamp(dot(n, sun.direction_to_light), 0.0, 1.0) / 3.14159265;
    return max(lit - key * (1.0 - visible), lit * 0.12);
}

@vertex
fn vertex(raw: Vertex) -> VertexOutput {
    var out: VertexOutput;
    let v = decompress_vertex(raw, raw.instance_index);
    let world = mesh_functions::get_world_from_local(raw.instance_index);
    out.world_position = mesh_functions::mesh_position_local_to_world(world, vec4(v.position, 1.0));
    if painted.wind > 0.0 {
        let p = out.world_position.xyz;
        let lift = clamp(p.y * 0.22, 0.0, 1.4);
        let gust = 0.6 + 0.4 * sin(globals.time * 0.37 + p.x * 0.05 + p.z * 0.04);
        let sway = sin(globals.time * 1.3 + p.x * 0.31 + p.z * 0.27) + 0.45 * sin(globals.time * 3.1 + p.x * 1.7 - p.z * 1.3);
        out.world_position.x += sway * lift * gust * painted.wind;
        out.world_position.z += sway * lift * gust * painted.wind * 0.6;
    }
    out.position = position_world_to_clip(out.world_position.xyz);
    out.world_normal = mesh_functions::mesh_normal_local_to_world(v.normal, raw.instance_index);
@if(VERTEX_UVS_A)
    out.uv = v.uv;
@if(VERTEX_UVS_B)
    out.uv_b = v.uv_b;
@if(VERTEX_TANGENTS)
    out.world_tangent = mesh_functions::mesh_tangent_local_to_world(world, v.tangent, raw.instance_index);
@if(VERTEX_COLORS)
    out.color = v.color;
@if(VERTEX_OUTPUT_INSTANCE_INDEX)
    out.instance_index = raw.instance_index;
    return out;
}

@fragment
fn fragment(in: VertexOutput, @builtin(front_facing) is_front: bool) -> FragmentOutput {
    var pbr = pbr_input_from_standard_material(in, is_front);
    let p = in.world_position.xyz;
    let g = normalize(in.world_normal);
    let a = abs(g);
    // Project along the dominant axis. Facets are flat, so one tap suffices;
    // explicit gradients keep the mip level continuous where the axis flips.
    let dx = dpdx(p); let dy = dpdy(p);
    var uv = p.xz; var ux = dx.xz; var uy = dy.xz;
    var t = vec3(1.0, 0.0, 0.0); var b = vec3(0.0, 0.0, 1.0);
    if a.x > a.y && a.x > a.z { uv = p.zy; ux = dx.zy; uy = dy.zy; t = vec3(0.0, 0.0, 1.0); b = vec3(0.0, 1.0, 0.0); }
    else if a.z > a.y { uv = p.xy; ux = dx.xy; uy = dy.xy; b = vec3(0.0, 1.0, 0.0); }
    let s = painted.scale;
    let paint = textureSampleGrad(paint_texture, paint_sampler, uv * s, ux * s, uy * s);
    let broad = textureSample(paint_texture, paint_sampler, p.xz * 0.021 + p.y * 0.013);
    let relief = textureSampleGrad(relief_texture, paint_sampler, uv * s, ux * s, uy * s).xy * 2.0 - 1.0;

    // Value and temperature vary per stroke: lights lean warm, darks lean cool.
    let stroke = (paint.r - 0.5) * 0.62 + (paint.g - 0.5) * 0.38 + (broad.a - 0.5) * 0.75;
    let tone = 1.0 + stroke * painted.paint;
    var albedo = pbr.material.base_color.rgb * tone;
    albedo *= mix(vec3(1.0), mix(vec3(0.86, 0.96, 1.14), vec3(1.10, 1.02, 0.84), clamp(stroke + 0.5, 0.0, 1.0)), painted.paint);
    albedo *= 1.0 - (1.0 - paint.b) * painted.crack;
    let height = clamp(p.y * 0.17, 0.0, 1.0);
    if painted.leaf > 0.0 {
        // Crown gradient: deep teal undergrowth, sunlit yellow-green tips.
        let crown = clamp(height + g.y * 0.22 + (paint.g - 0.5) * 0.25, 0.0, 1.0);
        albedo *= mix(vec3(0.50, 0.66, 0.78), vec3(1.36, 1.24, 0.84), crown);
    }
    let luma = dot(albedo, vec3(0.2126, 0.7152, 0.0722));
    albedo = max(mix(vec3(luma), albedo, painted.saturation), vec3(0.0));
    pbr.material.base_color = vec4(albedo, pbr.material.base_color.a);
    let base_rough = pbr.material.perceptual_roughness;
    pbr.material.perceptual_roughness = clamp(base_rough + (paint.g - 0.5) * 0.24 - (paint.b - 0.85) * painted.crack * 0.2, 0.32, 1.0);
    pbr.N = normalize(pbr.N + (t * relief.x + b * relief.y) * painted.relief);

    // The bake belongs to the ground. Contact darkening fades up each prop,
    // and tall geometry leaves its own footprint's cast shadow behind.
    let bake = textureSample(bake_texture, bake_sampler, p.xz / (painted.half_extent * 2.0) + 0.5);
    let ground = 1.0 - smoothstep(0.35, 1.8, p.y);
    let contact = 1.0 - smoothstep(0.0, 3.2, p.y);
    let drift = textureSample(paint_texture, paint_sampler, p.xz * 0.0052 + globals.time * vec2(0.0021, 0.0013)).a;
    let clouds = 1.0 - painted.cloud * smoothstep(0.55, 0.86, drift);
    pbr.directional_shadow_factor = mix(1.0, bake.r, ground * painted.sun) * clouds;
    let sky = mix(1.0, bake.g * bake.g, contact * painted.sky);
    pbr.diffuse_occlusion *= vec3(sky) * mix(1.0, 0.72 + 0.28 * paint.b, painted.crack);
    pbr.specular_occlusion *= sky;

    var color = apply_pbr_lighting(pbr);
    color = vec4(baked_sun(color.rgb, albedo * (1.0 - pbr.material.metallic), pbr.N, pbr.directional_shadow_factor), color.a);
    if painted.leaf > 0.0 && lights.n_directional_lights > 0u {
        // Light transmitted through thin leaves on the far side of the key.
        let sun = lights.directional_lights[0].direction_to_light;
        let through = clamp(-dot(pbr.N, sun) * 0.7 + 0.35, 0.0, 1.0) * pow(clamp(dot(-pbr.V, sun) * 0.5 + 0.72, 0.0, 1.0), 2.0);
        color += vec4(albedo * vec3(1.05, 1.15, 0.45) * lights.directional_lights[0].color.rgb * view.exposure
            * through * painted.leaf * pbr.directional_shadow_factor * 0.11, 0.0);
    }
    var out: FragmentOutput;
    out.color = main_pass_post_lighting_processing(pbr, color);
    return out;
}
