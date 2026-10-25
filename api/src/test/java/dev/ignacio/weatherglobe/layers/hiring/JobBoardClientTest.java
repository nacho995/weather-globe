package dev.ignacio.weatherglobe.layers.hiring;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

class JobBoardClientTest {

    private final RestClient.Builder greenhouseBuilder = RestClient.builder().baseUrl("https://gh.example");
    private final RestClient.Builder leverBuilder = RestClient.builder().baseUrl("https://lever.example");
    private final RestClient.Builder ashbyBuilder = RestClient.builder().baseUrl("https://ashby.example");
    private final MockRestServiceServer greenhouse = MockRestServiceServer.bindTo(greenhouseBuilder).build();
    private final MockRestServiceServer lever = MockRestServiceServer.bindTo(leverBuilder).build();
    private final MockRestServiceServer ashby = MockRestServiceServer.bindTo(ashbyBuilder).build();
    private final JobBoardClient client =
            new JobBoardClient(greenhouseBuilder.build(), leverBuilder.build(), ashbyBuilder.build());

    @Test
    void readsGreenhouseWithDescriptions() {
        greenhouse.expect(requestTo("https://gh.example/v1/boards/acme/jobs?content=true"))
                .andRespond(withSuccess("""
                        {"jobs": [{"title": "Backend Engineer", "location": {"name": "Madrid, Spain"},
                                   "content": "&lt;p&gt;Python and Go&lt;/p&gt;"}]}""", MediaType.APPLICATION_JSON));

        List<JobPosting> jobs = client.postings(JobBoard.GREENHOUSE, "acme");

        assertEquals(List.of(new JobPosting("Backend Engineer", "Madrid, Spain", false, "", "&lt;p&gt;Python and Go&lt;/p&gt;")), jobs);
    }

    @Test
    void readsLeverJoiningDescriptionListsAndLocations() {
        lever.expect(requestTo("https://lever.example/v0/postings/acme?mode=json"))
                .andRespond(withSuccess("""
                        [{"text": "Graduate Engineer", "workplaceType": "remote", "country": "ES",
                          "categories": {"location": "Madrid", "allLocations": ["Madrid", "Remote - Europe"]},
                          "descriptionPlain": "Intro", "additionalPlain": "Perks",
                          "lists": [{"text": "Requirements", "content": "<li>TypeScript</li>"}]}]""",
                        MediaType.APPLICATION_JSON));

        JobPosting job = client.postings(JobBoard.LEVER, "acme").get(0);

        assertEquals("Madrid; Remote - Europe", job.location());
        assertTrue(job.remote());
        assertEquals("ES", job.countryCode());
        assertTrue(job.description().contains("TypeScript"));
        assertTrue(job.description().contains("Perks"));
    }

    @Test
    void readsAshbyWithSecondaryLocations() {
        ashby.expect(requestTo("https://ashby.example/posting-api/job-board/acme"))
                .andRespond(withSuccess("""
                        {"jobs": [{"title": "ML Engineer", "location": "London", "isRemote": false,
                                   "secondaryLocations": [{"location": "Barcelona"}], "descriptionPlain": "C# and .NET"}]}""",
                        MediaType.APPLICATION_JSON));

        JobPosting job = client.postings(JobBoard.ASHBY, "acme").get(0);

        assertEquals("London; Barcelona", job.location());
        assertEquals("C# and .NET", job.description());
    }

    @Test
    void failsLoudlyWhenTheBoardIsDown() {
        greenhouse.expect(requestTo("https://gh.example/v1/boards/acme/jobs?content=true")).andRespond(withServerError());

        assertThrows(RestClientException.class, () -> client.postings(JobBoard.GREENHOUSE, "acme"));
    }
}
