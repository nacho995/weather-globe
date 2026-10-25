package dev.ignacio.weatherglobe.layers.hiring;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import tools.jackson.databind.json.JsonMapper;

/**
 * Lista curada de empresas (src/main/resources/hiring-companies.json).
 *
 * Curada a mano porque cada empresa usa su propio portal y su propio identificador en él, y porque
 * hay que comprobar que el portal es de verdad de esa empresa: "wise" y "ramp" en Greenhouse son
 * de otras empresas con el mismo nombre (comprobado en octubre de 2026).
 */
@Component
public class CuratedCompanies {

    // El identificador del portal acaba en la URL de la petición: solo slugs normales.
    private static final Pattern SLUG = Pattern.compile("[a-z0-9-]+");

    private final List<CuratedCompany> companies;

    // Con dos constructores Spring no sabe cuál usar y busca uno sin argumentos, que no existe.
    @Autowired
    public CuratedCompanies(JsonMapper mapper) {
        this(load(mapper));
    }

    CuratedCompanies(List<CuratedCompany> companies) {
        validate(companies);
        this.companies = List.copyOf(companies);
    }

    public List<CuratedCompany> all() {
        return companies;
    }

    /**
     * @param hqSource "wikidata" si la sede se comprobó allí, "manual" si se puso a mano. Solo
     *                 informa a quien mantenga la lista; no se usa en ejecución.
     */
    public record CuratedCompany(String id, String name, JobBoard board, String boardSlug, String city,
                                 String countryCode, double lat, double lon, String hqSource) {
    }

    private static List<CuratedCompany> load(JsonMapper mapper) {
        try (InputStream json = CuratedCompanies.class.getResourceAsStream("/hiring-companies.json")) {
            if (json == null) {
                throw new IllegalStateException("hiring-companies.json not found on the classpath");
            }
            return List.of(mapper.readValue(json, CuratedCompany[].class));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    // Un error en la lista debe impedir arrancar, no aparecer como una empresa rota en producción.
    private static void validate(List<CuratedCompany> companies) {
        Set<String> ids = new HashSet<>();
        for (CuratedCompany company : companies) {
            if (!ids.add(company.id())) {
                throw new IllegalStateException("Duplicate company id: " + company.id());
            }
            if (company.board() == null || company.boardSlug() == null || !SLUG.matcher(company.boardSlug()).matches()) {
                throw new IllegalStateException("Invalid job board for " + company.id());
            }
            if (Math.abs(company.lat()) > 90 || Math.abs(company.lon()) > 180) {
                throw new IllegalStateException("Invalid coordinates for " + company.id());
            }
        }
    }
}
