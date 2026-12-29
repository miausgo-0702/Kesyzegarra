// Inverted hull: back faces pushed outwards in screen space, so the contour
// keeps its pixel width at any zoom. The colour travels in the mesh tag.
import bevy_pbr::render::{
    forward_io::{Vertex, VertexOutput, decompress_vertex},
    mesh_functions,
    mesh_view_bindings::view,
    skinning,
    view_transformations::position_world_to_clip,
};

struct Outline { width: f32, glow: f32, sink: f32, pad: f32 }
@group(constants::MATERIAL_BIND_GROUP) @binding(0) var<uniform> outline: Outline;

@vertex
fn vertex(raw: Vertex) -> VertexOutput {
    var out: VertexOutput;
    let v = decompress_vertex(raw, raw.instance_index);
@if(SKINNED)
    let world = skinning::skin_model(v.joint_indices, v.joint_weights, raw.instance_index);
@else
    let world = mesh_functions::get_world_from_local(raw.instance_index);
@if(SKINNED)
    let normal = skinning::skin_normals(world, v.normal);
@else
    let normal = mesh_functions::mesh_normal_local_to_world(v.normal, raw.instance_index);
    out.world_normal = normal;
    out.world_position = mesh_functions::mesh_position_local_to_world(world, vec4(v.position, 1.0));
    out.position = position_world_to_clip(out.world_position.xyz);
    let ahead = position_world_to_clip(out.world_position.xyz + normal * 0.05);
    let aspect = vec2(view.viewport.z / view.viewport.w, 1.0);
    let push = (ahead.xy / ahead.w - out.position.xy / out.position.w) * aspect;
    let direction = push / max(length(push), 0.00001) / aspect;
    // Sink the hull a little behind the body: folds and overlapping plates then
    // hide their own lines and only the silhouette stays.
    let sunk = position_world_to_clip(out.world_position.xyz
        + normalize(out.world_position.xyz - view.world_position) * outline.sink);
    out.position.z = sunk.z / sunk.w * out.position.w;
    let pixels = max(outline.width * view.viewport.w / 720.0, 1.0);
    out.position.x += direction.x * pixels * 2.0 / view.viewport.w * out.position.w;
    out.position.y += direction.y * pixels * 2.0 / view.viewport.w * out.position.w;
@if(VERTEX_OUTPUT_INSTANCE_INDEX)
    out.instance_index = raw.instance_index;
    return out;
}

@fragment
fn fragment(in: VertexOutput) -> @location(0) vec4<f32> {
    let tag = mesh_functions::get_tag(in.instance_index);
    let rgb = vec3(f32(tag & 255u), f32((tag >> 8u) & 255u), f32((tag >> 16u) & 255u)) / 255.0;
    return vec4(rgb * rgb * outline.glow, 1.0);
}
