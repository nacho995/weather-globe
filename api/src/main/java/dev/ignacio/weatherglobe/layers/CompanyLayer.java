package dev.ignacio.weatherglobe.layers;

import java.util.List;

/** Empresas con sus métricas de contratación: para el listado y para las columnas del globo. */
public record CompanyLayer(LayerInfo info, List<HiringCompany> companies) implements Layer {

    /**
     * Métricas calculadas sobre las ofertas de ingeniería abiertas en su portal de empleo.
     *
     * @param accessibilityIndex media de los percentiles de juniorRoles, spainOrRemoteRoles,
     *                           stackRoles y engineeringRoles entre todas las empresas, de 0 a 100.
     *                           Es un indicador aproximado: cuenta puertas abiertas, no mide lo
     *                           difícil que es el proceso de selección.
     */
    public record HiringCompany(
            String id,
            String name,
            String city,
            String countryCode,
            double lat,
            double lon,
            String careersUrl,
            int openRoles,
            int engineeringRoles,
            int juniorRoles,
            int spainOrRemoteRoles,
            int stackRoles,
            StackCounts stack,
            double accessibilityIndex) {
    }

    /** Ofertas de ingeniería que mencionan cada lenguaje (una oferta puede contar en varios). */
    public record StackCounts(int python, int typescript, int java, int dotnet) {
    }

    @Override
    public int size() {
        return companies.size();
    }
}
