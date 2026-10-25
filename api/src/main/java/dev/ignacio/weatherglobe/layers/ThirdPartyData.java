package dev.ignacio.weatherglobe.layers;

import java.util.regex.Pattern;

/**
 * Limpieza común de datos de terceros. Wikidata lo edita cualquiera y todo lo que entra por aquí
 * acaba en la pantalla de otra persona, así que se trata como entrada no confiable.
 */
public final class ThirdPartyData {

    static final int MAX_TEXT_LENGTH = 120;
    private static final Pattern CONTROL_CHARS = Pattern.compile("\\p{Cntrl}");
    private static final Pattern WHITESPACE_RUNS = Pattern.compile("\\s+");

    private ThirdPartyData() {
    }

    /**
     * Quita caracteres de control, colapsa espacios y recorta a {@value #MAX_TEXT_LENGTH} caracteres.
     * NO escapa HTML: el JSON es dato, no HTML. Escapar es trabajo de quien lo pinta (en el
     * frontend, textContent y nunca innerHTML).
     */
    public static String cleanText(String raw) {
        if (raw == null) {
            return "";
        }
        String text = WHITESPACE_RUNS.matcher(CONTROL_CHARS.matcher(raw).replaceAll(" ")).replaceAll(" ").strip();
        // Se recorta por code points y no por char: cortar un emoji por la mitad deja basura.
        if (text.codePointCount(0, text.length()) > MAX_TEXT_LENGTH) {
            text = text.substring(0, text.offsetByCodePoints(0, MAX_TEXT_LENGTH));
        }
        return text;
    }

    public static boolean isValidCoordinate(double lat, double lon) {
        return lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
    }

    /** 4 decimales son ~11 m: de sobra para un globo y reduce el JSON de cables casi a la mitad. */
    public static double round4(double value) {
        return Math.round(value * 10_000) / 10_000.0;
    }
}
