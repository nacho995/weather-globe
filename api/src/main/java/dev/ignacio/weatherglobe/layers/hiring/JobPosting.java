package dev.ignacio.weatherglobe.layers.hiring;

/**
 * Una oferta, igual venga de Greenhouse, Lever o Ashby.
 *
 * @param location    todas las ubicaciones de la oferta en un texto ("Madrid, Spain; Remote - EMEA")
 * @param remote      el portal la marca explícitamente como remota
 * @param countryCode ISO alfa-2 si el portal lo da (solo algunos), o cadena vacía
 * @param description texto de la oferta (en Greenhouse viene con HTML escapado: para buscar
 *                    palabras da igual)
 */
public record JobPosting(String title, String location, boolean remote, String countryCode, String description) {
}
