package dev.ignacio.weatherglobe.layers;

import java.util.Arrays;
import java.util.Optional;

/**
 * Catálogo cerrado de capas. Que sea un enum es también una medida de seguridad: el slug de la URL
 * solo se acepta si coincide con uno de estos, y es el que da nombre al fichero en disco.
 *
 * minItems es la red de seguridad contra respuestas basura: si una descarga trae menos elementos,
 * se descarta y se sigue sirviendo la copia anterior. Los valores son ~la mitad de lo observado
 * en octubre de 2026.
 */
public enum LayerId {
    AI_RESEARCH("ai-research", LayerKind.POINTS, 100,
            "AI research", "Highly cited AI papers (>50 citations) in the last 3 years",
            "OpenAlex (CC0)",
            "Locations are city-level: institutions in the same city share coordinates."),
    CS_UNIVERSITIES("cs-universities", LayerKind.POINTS, 50,
            "Computer science universities", "Highly cited CS papers (>50 citations) in the last 3 years",
            "OpenAlex (CC0)",
            "Locations are city-level: institutions in the same city share coordinates."),
    SOFTWARE_COMPANIES("software-companies", LayerKind.POINTS, 50,
            "Software & tech companies", "Employees",
            "Wikidata (CC0)",
            "Community-edited data: employee counts can be outdated or wrong."),
    RND_SPENDING("rnd-spending", LayerKind.COUNTRIES, 80,
            "R&D spending", "% of GDP (most recent year, at most 10 years old)",
            "World Bank (CC BY 4.0)", null),
    RESEARCHERS("researchers", LayerKind.COUNTRIES, 70,
            "Researchers", "Researchers in R&D per million people (most recent year, at most 10 years old)",
            "World Bank (CC BY 4.0)", null),
    HIGHTECH_EXPORTS("hightech-exports", LayerKind.COUNTRIES, 90,
            "High-tech exports", "Current US$ (most recent year, at most 10 years old)",
            "World Bank (CC BY 4.0)", null),
    DATACENTERS("datacenters", LayerKind.POINTS, 1000,
            "Data centers", "Networks present in the facility",
            "PeeringDB", null),
    SUBMARINE_CABLES("submarine-cables", LayerKind.LINES, 300,
            "Submarine cables", "Cable routes",
            "TeleGeography Submarine Cable Map",
            "License not verified: check TeleGeography's terms before publishing."),
    // 59 empresas curadas (hiring-companies.json); con menos de 30 algo va mal en los portales.
    HIRING_COMPANIES("hiring-companies", LayerKind.COMPANIES, 30,
            "Tech companies hiring", "Accessibility index: junior, Spain/remote and stack-matching engineering roles",
            "Public job boards (Greenhouse, Lever, Ashby)",
            "Proxy, not a guarantee: it counts open roles, not how hard the hiring process is.");

    private final String slug;
    private final LayerKind kind;
    private final int minItems;
    private final String title;
    private final String metric;
    private final String attribution;
    private final String note;

    LayerId(String slug, LayerKind kind, int minItems, String title, String metric, String attribution, String note) {
        this.slug = slug;
        this.kind = kind;
        this.minItems = minItems;
        this.title = title;
        this.metric = metric;
        this.attribution = attribution;
        this.note = note;
    }

    public static Optional<LayerId> fromSlug(String slug) {
        return Arrays.stream(values()).filter(id -> id.slug.equals(slug)).findFirst();
    }

    public String slug() { return slug; }
    public LayerKind kind() { return kind; }
    public int minItems() { return minItems; }
    public String title() { return title; }
    public String metric() { return metric; }
    public String attribution() { return attribution; }
    public String note() { return note; }
}
