export const VERTEX = `#version 300 es
in vec2 a_uv;
uniform mat4 u_matrix;
out vec2 v_uv;
void main() {
  v_uv = a_uv;
  gl_Position = u_matrix * vec4(a_uv, 0.0, 1.0);
}`

/*
 * Cubic B-spline smoothing in four bilinear taps (Sigg and Hadwiger, GPU Gems 2 ch. 20). The
 * value field is zero outside the corridor, so it is divided by the smoothed mask: values keep
 * their level up to the corridor edge instead of darkening, and the mask alone sets the feather.
 */
export const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2DArray;

in vec2 v_uv;
uniform sampler2DArray u_values;
uniform sampler2D u_mask;
uniform sampler2D u_ramp;
uniform vec2 u_size;
uniform float u_frame;
uniform vec4 u_channel;
out vec4 fragColor;

void main() {
  vec2 coord = v_uv * u_size - 0.5;
  vec2 base = floor(coord);
  vec2 f = coord - base;
  vec2 f2 = f * f;
  vec2 f3 = f2 * f;
  vec2 w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0;
  vec2 w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
  vec2 w2 = (1.0 + 3.0 * f + 3.0 * f2 - 3.0 * f3) / 6.0;
  vec2 w3 = f3 / 6.0;
  vec2 g0 = w0 + w1;
  vec2 g1 = w2 + w3;
  vec2 h0 = (base - 1.0 + w1 / g0 + 0.5) / u_size;
  vec2 h1 = (base + 1.0 + w3 / g1 + 0.5) / u_size;

  float mask =
    g0.y * (g0.x * texture(u_mask, vec2(h0.x, h0.y)).r + g1.x * texture(u_mask, vec2(h1.x, h0.y)).r) +
    g1.y * (g0.x * texture(u_mask, vec2(h0.x, h1.y)).r + g1.x * texture(u_mask, vec2(h1.x, h1.y)).r);
  float feather = smoothstep(0.01, 0.6, mask);
  if (feather <= 0.0) {
    discard;
  }

  float lower = floor(u_frame);
  float mixer = u_frame - lower;
  float value = 0.0;
  for (int i = 0; i < 2; i++) {
    float layer = lower + float(i);
    float weight = i == 0 ? 1.0 - mixer : mixer;
    if (weight > 0.0) {
      vec4 sum =
        g0.y * (g0.x * texture(u_values, vec3(h0.x, h0.y, layer)) + g1.x * texture(u_values, vec3(h1.x, h0.y, layer))) +
        g1.y * (g0.x * texture(u_values, vec3(h0.x, h1.y, layer)) + g1.x * texture(u_values, vec3(h1.x, h1.y, layer)));
      value += weight * dot(sum, u_channel);
    }
  }

  float t = clamp(value / mask, 0.0, 1.0);
  vec4 colour = texture(u_ramp, vec2(mix(0.5 / 256.0, 255.5 / 256.0, t), 0.5));
  fragColor = colour * feather;
}`
