uniform sampler2D dayMap;
uniform sampler2D nightMap;
uniform sampler2D waterMap;
uniform sampler2D overlayMap;   // coropleta de países; transparente si no hay capa activa
uniform float overlayStrength;  // 0 sin capa de países, 1 con ella
uniform vec3 sunDirection; // unitario, en coordenadas de mundo

varying vec2 vUv;
varying vec3 vWorldNormal;
varying vec3 vWorldPosition;

void main() {
  vec3 normal = normalize(vWorldNormal);
  vec3 viewDirection = normalize(cameraPosition - vWorldPosition);

  // Coseno del ángulo entre la superficie y el sol: 1 a mediodía, 0 en el terminador, <0 de noche.
  float sunAngle = dot(normal, sunDirection);
  // Transición suave alrededor del terminador: el crepúsculo real ocupa unos grados, no es un corte.
  float daylight = smoothstep(-0.10, 0.20, sunAngle);

  // Exponente < 1: la luz cae más despacio que con Lambert puro. Imita que la atmósfera dispersa
  // luz y mantiene claro casi todo el hemisferio iluminado, como en las fotos reales.
  float diffuse = pow(max(sunAngle, 0.0), 0.65);
  vec3 day = texture2D(dayMap, vUv).rgb * (0.03 + 0.97 * diffuse);
  // Neblina azul de la dispersión de Rayleigh: sin ella el océano de día se ve negro, no azul.
  day = mix(day, vec3(0.10, 0.22, 0.42), 0.12);

  // Black Marble trae ciudades y, muy tenue, el terreno. Se separan por luminancia: las ciudades
  // en tono sodio cálido y el terreno en gris frío casi negro (multiplicarlo por el tono cálido lo volvía morado).
  vec3 nightTexel = texture2D(nightMap, vUv).rgb;
  float luminance = dot(nightTexel, vec3(0.2126, 0.7152, 0.0722));
  vec3 cityLights = vec3(1.0, 0.70, 0.40) * smoothstep(0.04, 0.45, luminance) * 1.8;
  vec3 moonlitGround = vec3(0.55, 0.65, 0.85) * luminance * 0.35;
  vec3 night = cityLights + moonlitGround;

  vec3 color = mix(night, day, daylight);

  // Capa de países: se apaga un poco el fondo para que el dato destaque, y el color del país se
  // pinta igual de día que de noche, porque aquí manda que el dato se lea, no el realismo.
  vec4 overlay = texture2D(overlayMap, vUv);
  color *= mix(1.0, 0.55, overlayStrength);
  color = mix(color, overlay.rgb, overlay.a * overlayStrength);

  // Reflejo del sol en el agua (Blinn-Phong), solo donde la máscara dice que hay agua.
  // Dos lóbulos: un núcleo pequeño e intenso y un brillo amplio y débil, como el oleaje real.
  // Uno solo, grande, parecía un foco pegado al planeta.
  float water = texture2D(waterMap, vUv).r;
  vec3 halfway = normalize(sunDirection + viewDirection);
  float specular = max(dot(normal, halfway), 0.0);
  float glint = (pow(specular, 400.0) * 0.30 + pow(specular, 30.0) * 0.06) * water * daylight;
  color += vec3(1.0, 0.93, 0.80) * glint;

  // Tinte azul hacia el borde (Fresnel): el aire se ve más espeso cuanto más rasante es la mirada.
  // Enlaza con el halo exterior para que no haya un salto entre superficie y atmósfera.
  float fresnel = pow(1.0 - max(dot(normal, viewDirection), 0.0), 4.0);
  color += vec3(0.30, 0.55, 1.0) * fresnel * 0.5 * smoothstep(-0.2, 0.5, sunAngle);

  gl_FragColor = vec4(color, 1.0);
  // Aplica el tone mapping y la conversión a sRGB configurados en el renderer.
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
