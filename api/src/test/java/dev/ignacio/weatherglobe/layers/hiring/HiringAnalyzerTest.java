package dev.ignacio.weatherglobe.layers.hiring;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.web.client.ResourceAccessException;

import dev.ignacio.weatherglobe.layers.CompanyLayer.HiringCompany;
import dev.ignacio.weatherglobe.layers.CompanyLayer.StackCounts;
import dev.ignacio.weatherglobe.layers.hiring.CuratedCompanies.CuratedCompany;
import dev.ignacio.weatherglobe.layers.hiring.HiringAnalyzer.Counts;

class HiringAnalyzerTest {

    private static CuratedCompany company(String id) {
        return new CuratedCompany(id, id.toUpperCase(), JobBoard.GREENHOUSE, id, "Madrid", "ES", 40.4, -3.7, "manual");
    }

    private static JobPosting job(String title, String location, String description) {
        return new JobPosting(title, location, false, "", description);
    }

    @Test
    void countsOnlyEngineeringRolesAndTheirAttributes() {
        Counts counts = HiringAnalyzer.count(company("acme"), List.of(
                job("Junior Backend Engineer", "Madrid, Spain", "Python and TypeScript"),
                job("Senior Software Engineer", "Remote - US", "Java"),
                job("Software Engineer", "London", "Kubernetes"),
                job("Account Executive", "Madrid, Spain", "Python"))); // no es ingeniería: no cuenta

        assertEquals(4, counts.open());
        assertEquals(3, counts.engineering());
        assertEquals(1, counts.junior());
        assertEquals(1, counts.spainOrRemote());
        assertEquals(2, counts.stack());
        assertEquals(new StackCounts(1, 1, 1, 0), counts.stackCounts());
    }

    @Test
    void indexIsTheMeanPercentileAndRanksTheMostAccessibleFirst() {
        List<HiringCompany> ranked = HiringAnalyzer.withIndex(List.of(
                new Counts(company("closed"), 5, 1, 0, 0, 0, new StackCounts(0, 0, 0, 0)),
                new Counts(company("open"), 90, 40, 6, 12, 30, new StackCounts(20, 10, 5, 1)),
                new Counts(company("middle"), 30, 10, 2, 3, 8, new StackCounts(5, 3, 0, 0))));

        assertEquals(List.of("open", "middle", "closed"), ranked.stream().map(HiringCompany::id).toList());
        assertEquals(100.0, ranked.get(0).accessibilityIndex());
        assertEquals(0.0, ranked.get(2).accessibilityIndex());
        assertEquals("https://job-boards.greenhouse.io/open", ranked.get(0).careersUrl());
    }

    @Test
    void aBrokenJobBoardIsSkippedInsteadOfFailingTheWholeLayer() {
        JobBoardClient boards = mock(JobBoardClient.class);
        when(boards.postings(eq(JobBoard.GREENHOUSE), eq("up"))).thenReturn(List.of(job("Software Engineer", "Madrid", "")));
        when(boards.postings(eq(JobBoard.GREENHOUSE), eq("down"))).thenThrow(new ResourceAccessException("timeout"));
        var analyzer = new HiringAnalyzer(new CuratedCompanies(List.of(company("up"), company("down"))), boards);

        List<HiringCompany> companies = analyzer.companies();

        assertEquals(List.of("up"), companies.stream().map(HiringCompany::id).toList());
    }
}
