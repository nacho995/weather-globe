import { BufferAttribute, BufferGeometry, Points, PointsMaterial } from 'three';

/**
 * Fondo de estrellas procedural: nítido a cualquier resolución y sin textura que descargar.
 */
export function createStars(count = 6000, radius = 60): Points {
  // Float32Array: el formato que la GPU consume directamente, sin conversión.
  // 3 floats por estrella (x, y, z) y otros 3 para el color.
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    // Reparto uniforme sobre la esfera. Elegir latitud y longitud al azar NO lo es: amontonaría
    // estrellas en los polos. Con z uniforme en [-1, 1] cada franja recibe las que le tocan por área.
    const z = Math.random() * 2 - 1;
    const angle = Math.random() * Math.PI * 2;
    const ring = Math.sqrt(1 - z * z);
    positions.set([radius * ring * Math.cos(angle), radius * z, radius * ring * Math.sin(angle)], i * 3);

    // Brillo con cola larga: muchas estrellas tenues y pocas brillantes, como el cielo real.
    const brightness = 0.25 + 0.75 * Math.random() ** 6;
    // Leve variación de temperatura de color: de azuladas a algo cálidas.
    const warmth = Math.random();
    colors.set([brightness * (0.85 + 0.15 * warmth), brightness * 0.9, brightness * (1.0 - 0.2 * warmth)], i * 3);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));

  const material = new PointsMaterial({
    size: 1.6,
    sizeAttenuation: false, // tamaño en píxeles: las estrellas no crecen al hacer zoom
    vertexColors: true,
    depthWrite: false,
  });
  return new Points(geometry, material);
}
