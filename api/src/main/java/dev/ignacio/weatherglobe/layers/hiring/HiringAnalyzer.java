package dev.ignacio.weatherglobe.layers.hiring;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.function.ToIntFunction;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import dev.ignacio.weatherglobe.layers.CompanyLayer.HiringCompany;
import dev.ignacio.weatherglobe.layers.CompanyLayer.StackCounts;
import dev.ignacio.weatherglobe.layers.hiring.CuratedCompanies.CuratedCompany;

/**
 * Descarga las ofertas de cada empresa curada, cuenta las que interesan y calcula el índice de
 * accesibilidad. Una empresa cuyo portal falla se omite: no tumba la capa entera.
 */
@Component
public class HiringAnalyzer {

    private static final Logger log = LoggerFactory.getLogger(HiringAnalyzer.class);

    private final CuratedCompanies curated;
    private final JobBoardClient jobBoards;

    public HiringAnalyzer(CuratedCompanies curated, JobBoardClient jobBoards) {
        this.curated = curated;
        this.jobBoards = jobBoards;
    }

    /** Empresas con sus métricas, ordenadas de mayor a menor índice de accesibilidad. */
    public List<HiringCompany> companies() {
        List<Counts> counted = new ArrayList<>();
        // Una a una y no en paralelo: es una tarea diaria en segundo plano, y así nunca hay más de
        // un portal (hasta ~13 MB) en memoria a la vez.
        for (CuratedCompany company : curated.all()) {
            try {
                counted.add(count(company, jobBoards.postings(company.board(), company.boardSlug())));
            } catch (RuntimeException e) {
                log.warn("Job board of {} skipped: {}", company.id(), e.toString());
            }
        }
        return withIndex(counted);
    }

    static Counts count(CuratedCompany company, List<JobPosting> postings) {
        int engineering = 0;
        int junior = 0;
        int spainOrRemote = 0;
        int stack = 0;
        int python = 0;
        int typescript = 0;
        int java = 0;
        int dotnet = 0;
        for (JobPosting job : postings) {
            if (!JobClassifier.isEngineering(job)) {
                continue;
            }
            engineering++;
            if (JobClassifier.isJunior(job)) junior++;
            if (JobClassifier.isSpainOrRemoteEurope(job)) spainOrRemote++;
            boolean py = JobClassifier.mentions(JobClassifier.PYTHON, job);
            boolean ts = JobClassifier.mentions(JobClassifier.TYPESCRIPT, job);
            boolean jv = JobClassifier.mentions(JobClassifier.JAVA, job);
            boolean net = JobClassifier.mentions(JobClassifier.DOTNET, job);
            if (py) python++;
            if (ts) typescript++;
            if (jv) java++;
            if (net) dotnet++;
            if (py || ts || jv || net) stack++;
        }
        return new Counts(company, postings.size(), engineering, junior, spainOrRemote, stack,
                new StackCounts(python, typescript, java, dotnet));
    }

    /**
     * Índice = media de los percentiles de cuatro métricas, de 0 a 100. Percentiles y no valores
     * brutos: así una empresa enorme no gana solo por volumen, cada criterio pesa lo mismo.
     */
    static List<HiringCompany> withIndex(List<Counts> counted) {
        double[] junior = percentiles(counted, Counts::junior);
        double[] spain = percentiles(counted, Counts::spainOrRemote);
        double[] stack = percentiles(counted, Counts::stack);
        double[] engineering = percentiles(counted, Counts::engineering);

        List<HiringCompany> companies = new ArrayList<>();
        for (int i = 0; i < counted.size(); i++) {
            Counts c = counted.get(i);
            double index = Math.round((junior[i] + spain[i] + stack[i] + engineering[i]) / 4 * 1000) / 10.0;
            CuratedCompany company = c.company();
            companies.add(new HiringCompany(company.id(), company.name(), company.city(), company.countryCode(),
                    company.lat(), company.lon(), company.board().careersUrl(company.boardSlug()),
                    c.open(), c.engineering(), c.junior(), c.spainOrRemote(), c.stack(), c.stackCounts(), index));
        }
        companies.sort(Comparator.comparingDouble(HiringCompany::accessibilityIndex).reversed());
        return companies;
    }

    /** Percentil de cada valor (0 el menor, 1 el mayor). Los empates comparten el rango medio. */
    static double[] percentiles(List<Counts> counted, ToIntFunction<Counts> metric) {
        int n = counted.size();
        double[] result = new double[n];
        if (n <= 1) {
            java.util.Arrays.fill(result, 1);
            return result;
        }
        Integer[] order = new Integer[n];
        for (int i = 0; i < n; i++) order[i] = i;
        java.util.Arrays.sort(order, Comparator.comparingInt(i -> metric.applyAsInt(counted.get(i))));
        for (int start = 0; start < n; ) {
            int end = start;
            int value = metric.applyAsInt(counted.get(order[start]));
            while (end + 1 < n && metric.applyAsInt(counted.get(order[end + 1])) == value) end++;
            double rank = (start + end) / 2.0 / (n - 1);
            for (int i = start; i <= end; i++) result[order[i]] = rank;
            start = end + 1;
        }
        return result;
    }

    record Counts(CuratedCompany company, int open, int engineering, int junior, int spainOrRemote, int stack,
                  StackCounts stackCounts) {
    }
}
