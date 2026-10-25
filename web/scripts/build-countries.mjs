// Generates public/data/countries.json from Natural Earth 1:50m admin-0 countries (public domain).
// Usage: node scripts/build-countries.mjs
//
// Output: [{ iso3, name, rings: [[lon, lat, lon, lat, ...], ...] }]. Flat number arrays and two
// decimals (~1 km) take the 3 MB GeoJSON down to a fraction while keeping every small country.
import { writeFileSync } from 'node:fs';

// Pinned commit: the same input always produces the same file.
const SOURCE =
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/ca96624a56bd078437bca8184e78163e5039ad19/geojson/ne_50m_admin_0_countries.geojson';

const round = (value) => Math.round(value * 100) / 100;

const response = await fetch(SOURCE);
if (!response.ok) {
  throw new Error(`Natural Earth download failed: HTTP ${response.status}`);
}
const geojson = await response.json();

const countries = geojson.features.map((feature) => {
  const { ISO_A3_EH: iso3, NAME: name } = feature.properties;
  const polygons = feature.geometry.type === 'MultiPolygon' ? feature.geometry.coordinates : [feature.geometry.coordinates];
  const rings = polygons.flat().map((ring) => {
    const flat = [];
    for (const [lon, lat] of ring) {
      const x = round(lon);
      const y = round(lat);
      // After rounding, consecutive points often collapse into the same one: drop the repeats.
      if (flat.length === 0 || flat[flat.length - 2] !== x || flat[flat.length - 1] !== y) {
        flat.push(x, y);
      }
    }
    return flat;
  });
  // ISO_A3_EH and not ISO_A3: in ISO_A3, France and Norway are "-99".
  return { iso3, name, rings: rings.filter((ring) => ring.length >= 6) };
});

writeFileSync('public/data/countries.json', JSON.stringify(countries));
console.log(`${countries.length} countries written to public/data/countries.json`);
