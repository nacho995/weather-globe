package dev.ignacio.weatherglobe.layers;

import java.time.Clock;
import java.time.LocalDate;
import java.time.Year;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

import org.springframework.stereotype.Component;

import dev.ignacio.weatherglobe.layers.CountryLayer.CountryValue;
import dev.ignacio.weatherglobe.layers.PointLayer.GeoPoint;
import dev.ignacio.weatherglobe.layers.hiring.HiringAnalyzer;
import dev.ignacio.weatherglobe.layers.sources.OpenAlexClient;
import dev.ignacio.weatherglobe.layers.sources.PeeringDbClient;
import dev.ignacio.weatherglobe.layers.sources.SubmarineCableClient;
import dev.ignacio.weatherglobe.layers.sources.WikidataClient;
import dev.ignacio.weatherglobe.layers.sources.WorldBankClient;

/** Qué fuente y qué parámetros producen cada capa. */
@Component
public class LayerCatalog {

    static final String AI_SUBFIELD = "primary_topic.subfield.id:1702";
    static final String CS_FIELD = "primary_topic.field.id:17";
    static final int RESEARCH_WINDOW_YEARS = 3;
    static final int MAX_INDICATOR_AGE_YEARS = 10;

    // EnumMap: por dentro es un array indexado por el ordinal del enum. Más rápido y compacto
    // que un HashMap, y se recorre en el orden en que están declaradas las capas.
    private final Map<LayerId, Supplier<Layer>> fetchers = new EnumMap<>(LayerId.class);
    private final Clock clock;

    public LayerCatalog(OpenAlexClient openAlex, WikidataClient wikidata, WorldBankClient worldBank,
                        PeeringDbClient peeringDb, SubmarineCableClient cables, HiringAnalyzer hiring, Clock clock) {
        this.clock = clock;
        fetchers.put(LayerId.AI_RESEARCH,
                () -> points(LayerId.AI_RESEARCH, openAlex.topInstitutions(AI_SUBFIELD, researchSince(), false)));
        fetchers.put(LayerId.CS_UNIVERSITIES,
                () -> points(LayerId.CS_UNIVERSITIES, openAlex.topInstitutions(CS_FIELD, researchSince(), true)));
        fetchers.put(LayerId.SOFTWARE_COMPANIES,
                () -> points(LayerId.SOFTWARE_COMPANIES, wikidata.softwareCompanies()));
        fetchers.put(LayerId.RND_SPENDING,
                () -> countries(LayerId.RND_SPENDING, worldBank.latestValues("GB.XPD.RSDV.GD.ZS", minIndicatorYear())));
        fetchers.put(LayerId.RESEARCHERS,
                () -> countries(LayerId.RESEARCHERS, worldBank.latestValues("SP.POP.SCIE.RD.P6", minIndicatorYear())));
        fetchers.put(LayerId.HIGHTECH_EXPORTS,
                () -> countries(LayerId.HIGHTECH_EXPORTS, worldBank.latestValues("TX.VAL.TECH.CD", minIndicatorYear())));
        fetchers.put(LayerId.DATACENTERS,
                () -> points(LayerId.DATACENTERS, peeringDb.facilities()));
        fetchers.put(LayerId.SUBMARINE_CABLES,
                () -> new LineLayer(LayerInfo.of(LayerId.SUBMARINE_CABLES, clock.instant()), cables.cables()));
        fetchers.put(LayerId.HIRING_COMPANIES,
                () -> new CompanyLayer(LayerInfo.of(LayerId.HIRING_COMPANIES, clock.instant()), hiring.companies()));

        // Si alguien añade una capa al enum y olvida su fuente, la app no arranca en vez de dar 503 eterno.
        if (fetchers.size() != LayerId.values().length) {
            throw new IllegalStateException("Every LayerId needs a fetcher");
        }
    }

    /** Descarga la capa del proveedor. Lanza excepción si el proveedor falla. */
    public Layer fetch(LayerId id) {
        return fetchers.get(id).get();
    }

    private PointLayer points(LayerId id, List<GeoPoint> points) {
        return new PointLayer(LayerInfo.of(id, clock.instant()), points);
    }

    private CountryLayer countries(LayerId id, List<CountryValue> values) {
        return new CountryLayer(LayerInfo.of(id, clock.instant()), values);
    }

    private LocalDate researchSince() {
        return LocalDate.now(clock).minusYears(RESEARCH_WINDOW_YEARS);
    }

    private int minIndicatorYear() {
        return Year.now(clock).getValue() - MAX_INDICATOR_AGE_YEARS;
    }
}
