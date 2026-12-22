// 胶片质感：偏色 + 影调 + 颗粒 + 暗角。
// 宿主已经拼好 #version、精度、vUv / fragColor / uTex / uSize / uProgress / uTime 等和公共函数（luma、hash…）。

uniform float u_amount;
uniform vec3 u_tint;
uniform bool u_grain;
uniform float u_vignette;
uniform int u_look;

vec3 applyLook(vec3 c) {
  if (u_look == 1) {
    // 浓郁：加对比、加饱和
    c = (c - 0.5) * 1.18 + 0.5;
    float l = luma(c);
    c = mix(vec3(l), c, 1.2);
  } else if (u_look == 2) {
    // 褪色：抬黑位、降饱和
    c = mix(vec3(0.08), c, 0.88);
    c = mix(vec3(luma(c)), c, 0.75);
  } else {
    // 柔和：轻微压高光
    c = c / (1.0 + c * 0.12);
  }
  return c;
}

void main() {
  vec4 src = texture(uTex, vUv);
  vec3 c = applyLook(src.rgb) * mix(vec3(1.0), u_tint, 0.6);
  if (u_grain) {
    float n = hash(vUv * uSize + fract(uTime * 7.0) * 113.0) - 0.5;
    c += n * 0.08;
  }
  vec2 d = vUv - 0.5;
  c *= 1.0 - u_vignette * smoothstep(0.25, 0.75, length(d * vec2(uSize.x / max(uSize.y, 1.0), 1.0)));
  fragColor = vec4(mix(src.rgb, clamp(c, 0.0, 1.0), u_amount), src.a);
}
