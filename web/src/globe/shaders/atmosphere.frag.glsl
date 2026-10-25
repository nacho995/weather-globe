uniform vec3 sunDirection;
uniform vec3 glowColor;
uniform float limbCos; // coseno en el punto de la cáscara donde la mirada roza la Tierra

varying vec3 vWorldNormal;
varying vec3 vWorldPosition;

void main() {
  vec3 normal = normalize(vWorldNormal);
  vec3 viewDirection = normalize(cameraPosition - vWorldPosition);

  // Se ve la cara interior de una esfera algo mayor que la Tierra. "facing" vale 0 en el borde
  // exterior de esa esfera y limbCos justo pegado a la Tierra. Normalizado a [0, 1], el halo
  // es máximo junto al planeta y llega exactamente a 0 en el borde: sin anillo duro.
  float facing = -dot(normal, viewDirection);
  float t = clamp(facing / limbCos, 0.0, 1.0);
  float rim = pow(t, 4.0);

  // El halo brilla en el lado de día y casi se apaga en el de noche; sin esto parece un anillo de
  // neón uniforme. Ese 12 % mínimo es la atmósfera iluminada por detrás, como en las fotos orbitales.
  float lit = mix(0.12, 1.0, smoothstep(-0.3, 0.5, dot(normal, sunDirection)));

  gl_FragColor = vec4(glowColor * rim * lit, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
