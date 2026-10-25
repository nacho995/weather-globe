package dev.ignacio.weatherglobe.layers.hiring;

import java.time.Duration;
import java.util.List;
import java.util.Objects;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import com.fasterxml.jackson.annotation.JsonProperty;

import dev.ignacio.weatherglobe.common.HttpClients;

/**
 * Descarga las ofertas públicas de una empresa en Greenhouse, Lever o Ashby y las traduce a
 * {@link JobPosting}. Cada plataforma tiene su formato; fuera de esta clase nadie lo conoce.
 */
@Component
public class JobBoardClient {

    // Con descripciones, el portal de una empresa grande ocupa hasta ~13 MB: tiempo de lectura amplio.
    private static final Duration READ_TIMEOUT = Duration.ofSeconds(60);

    private final RestClient greenhouse;
    private final RestClient lever;
    private final RestClient ashby;

    @Autowired
    public JobBoardClient(@Value("${greenhouse.base-url}") String greenhouseUrl,
                          @Value("${lever.base-url}") String leverUrl,
                          @Value("${ashby.base-url}") String ashbyUrl,
                          @Value("${layers.user-agent}") String userAgent) {
        this(client(greenhouseUrl, userAgent), client(leverUrl, userAgent), client(ashbyUrl, userAgent));
    }

    JobBoardClient(RestClient greenhouse, RestClient lever, RestClient ashby) {
        this.greenhouse = greenhouse;
        this.lever = lever;
        this.ashby = ashby;
    }

    private static RestClient client(String baseUrl, String userAgent) {
        return HttpClients.restClient(baseUrl, Duration.ofSeconds(5), READ_TIMEOUT, userAgent).build();
    }

    /** @throws RestClientException si el portal no responde o devuelve algo inesperado */
    public List<JobPosting> postings(JobBoard board, String slug) {
        return switch (board) {
            case GREENHOUSE -> greenhouse(slug);
            case LEVER -> lever(slug);
            case ASHBY -> ashby(slug);
        };
    }

    private List<JobPosting> greenhouse(String slug) {
        GreenhouseResponse response = greenhouse.get()
                .uri(uri -> uri.path("/v1/boards/{slug}/jobs").queryParam("content", true).build(slug))
                .retrieve()
                .body(GreenhouseResponse.class);
        if (response == null || response.jobs() == null) {
            throw new RestClientException("Greenhouse returned no jobs for " + slug);
        }
        return response.jobs().stream()
                .map(job -> new JobPosting(text(job.title()), job.location() == null ? "" : text(job.location().name()),
                        false, "", text(job.content())))
                .toList();
    }

    private List<JobPosting> lever(String slug) {
        LeverJob[] jobs = lever.get()
                .uri(uri -> uri.path("/v0/postings/{slug}").queryParam("mode", "json").build(slug))
                .retrieve()
                .body(LeverJob[].class);
        if (jobs == null) {
            throw new RestClientException("Lever returned no jobs for " + slug);
        }
        return Stream.of(jobs)
                .map(job -> new JobPosting(
                        text(job.text()),
                        job.categories() == null ? "" : String.join("; ", job.categories().allLocations()),
                        "remote".equalsIgnoreCase(job.workplaceType()),
                        text(job.country()),
                        Stream.concat(Stream.of(job.descriptionPlain(), job.additionalPlain()),
                                        job.lists() == null ? Stream.empty() : job.lists().stream().map(LeverList::content))
                                .filter(Objects::nonNull)
                                .collect(Collectors.joining("\n"))))
                .toList();
    }

    private List<JobPosting> ashby(String slug) {
        AshbyResponse response = ashby.get()
                .uri("/posting-api/job-board/{slug}", slug)
                .retrieve()
                .body(AshbyResponse.class);
        if (response == null || response.jobs() == null) {
            throw new RestClientException("Ashby returned no jobs for " + slug);
        }
        return response.jobs().stream()
                .map(job -> new JobPosting(
                        text(job.title()),
                        Stream.concat(Stream.of(job.location()),
                                        job.secondaryLocations() == null ? Stream.empty()
                                                : job.secondaryLocations().stream().map(AshbyLocation::location))
                                .filter(Objects::nonNull)
                                .collect(Collectors.joining("; ")),
                        Boolean.TRUE.equals(job.isRemote()) || "remote".equalsIgnoreCase(job.workplaceType()),
                        "",
                        text(job.descriptionPlain())))
                .toList();
    }

    private static String text(String value) {
        return value == null ? "" : value;
    }

    // ---- Formato de cada plataforma: solo los campos que se leen; el resto se ignora. ----

    record GreenhouseResponse(List<GreenhouseJob> jobs) {
    }

    record GreenhouseJob(String title, GreenhouseLocation location, String content) {
    }

    record GreenhouseLocation(String name) {
    }

    record LeverJob(String text, LeverCategories categories, String workplaceType, String country,
                    String descriptionPlain, String additionalPlain, List<LeverList> lists) {
    }

    record LeverCategories(String location, List<String> allLocations) {
        @Override
        public List<String> allLocations() {
            // allLocations solo aparece en algunas ofertas; location casi siempre.
            if (allLocations != null && !allLocations.isEmpty()) {
                return allLocations;
            }
            return location == null ? List.of() : List.of(location);
        }
    }

    record LeverList(String text, String content) {
    }

    record AshbyResponse(List<AshbyJob> jobs) {
    }

    record AshbyJob(String title, String location, Boolean isRemote, String workplaceType, String descriptionPlain,
                    @JsonProperty("secondaryLocations") List<AshbyLocation> secondaryLocations) {
    }

    record AshbyLocation(String location) {
    }
}
