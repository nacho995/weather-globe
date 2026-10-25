package dev.ignacio.weatherglobe.layers.hiring;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;

import org.junit.jupiter.api.Test;

import dev.ignacio.weatherglobe.layers.hiring.CuratedCompanies.CuratedCompany;

import tools.jackson.databind.json.JsonMapper;

class CuratedCompaniesTest {

    private static CuratedCompany company(String id, String slug, double lat) {
        return new CuratedCompany(id, id, JobBoard.GREENHOUSE, slug, "City", "ES", lat, 0, "manual");
    }

    @Test
    void theShippedListIsValid() {
        List<CuratedCompany> companies = new CuratedCompanies(JsonMapper.builder().build()).all();

        assertEquals(59, companies.size());
        assertTrue(companies.stream().anyMatch(c -> c.id().equals("preply") && c.countryCode().equals("ES")));
        // Comprobado a mano: estos portales eran de otras empresas con el mismo nombre.
        assertTrue(companies.stream().noneMatch(c -> List.of("wise", "ramp", "miro").contains(c.boardSlug())));
    }

    @Test
    void rejectsDuplicateIds() {
        assertThrows(IllegalStateException.class,
                () -> new CuratedCompanies(List.of(company("a", "a", 0), company("a", "b", 0))));
    }

    @Test
    void rejectsSlugsThatCouldAlterTheRequestUrl() {
        assertThrows(IllegalStateException.class, () -> new CuratedCompanies(List.of(company("a", "../admin", 0))));
        assertThrows(IllegalStateException.class, () -> new CuratedCompanies(List.of(company("a", "a?x=1", 0))));
    }

    @Test
    void rejectsImpossibleCoordinates() {
        assertThrows(IllegalStateException.class, () -> new CuratedCompanies(List.of(company("a", "a", 91))));
    }
}
