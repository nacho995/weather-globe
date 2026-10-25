package dev.ignacio.weatherglobe.layers.hiring;

import java.util.regex.Pattern;

/**
 * Clasifica ofertas por su título, ubicación y descripción. Son heurísticas sobre texto libre:
 * fallarán en casos raros, por eso el resultado se presenta como indicador y no como dato exacto.
 */
public final class JobClassifier {

    private static final Pattern ENGINEERING = Pattern.compile(
            "engineer|developer|software|\\bsre\\b|devops|data scien|machine learning|\\bml\\b|back-?end|front-?end"
                    + "|full[- ]?stack|programador|desarrollador|ingenier",
            Pattern.CASE_INSENSITIVE);
    // "Solutions Engineer", "Sales Engineer" o "Support Engineer" llevan "engineer" pero no son desarrollo.
    private static final Pattern NOT_ENGINEERING = Pattern.compile(
            "sales|solutions? (engineer|architect)|account|recruit|customer|support engineer|partner|marketing",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern JUNIOR = Pattern.compile(
            "\\b(junior|jr\\.?|graduate|grad|new[- ]grad|entry[- ]level|early[- ]career|intern|internship|trainee"
                    + "|apprentice(ship)?|becari[oa]|pr[aá]cticas|praktikum|working student|werkstudent"
                    + "|associate (software|engineer|developer))\\b",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern SPAIN = Pattern.compile(
            "\\b(spain|españa|espana|madrid|barcelona|valencia|sevilla|seville|m[aá]laga|bilbao|zaragoza)\\b",
            Pattern.CASE_INSENSITIVE);
    // "Home based" es como lo escribe Canonical ("Home based - EMEA"): comprobado en sus ofertas.
    private static final Pattern REMOTE = Pattern.compile("\\b(remote|remoto|anywhere|distributed|home[- ]based)\\b",
            Pattern.CASE_INSENSITIVE);
    // "Remote" a secas suele significar "remoto desde EE. UU.": solo cuenta si dice que vale desde Europa.
    private static final Pattern EUROPE_SCOPE = Pattern.compile(
            "\\b(europe|european|emea|eu|spain|españa|worldwide|global|anywhere|international)\\b",
            Pattern.CASE_INSENSITIVE);

    static final Pattern PYTHON = Pattern.compile("\\bpython\\b", Pattern.CASE_INSENSITIVE);
    static final Pattern TYPESCRIPT = Pattern.compile("\\b(typescript|javascript|node\\.?js|react)\\b",
            Pattern.CASE_INSENSITIVE);
    // \bjava\b no casa con "javascript": tras "java" viene una letra y no hay frontera de palabra.
    static final Pattern JAVA = Pattern.compile("\\bjava\\b", Pattern.CASE_INSENSITIVE);
    // ".net" sin letra ni punto delante, para no confundirlo con dominios como "stripe.net".
    static final Pattern DOTNET = Pattern.compile("(?<![\\w.])\\.net\\b|\\bc#|\\basp\\.net\\b", Pattern.CASE_INSENSITIVE);

    private JobClassifier() {
    }

    public static boolean isEngineering(JobPosting job) {
        return ENGINEERING.matcher(job.title()).find() && !NOT_ENGINEERING.matcher(job.title()).find();
    }

    public static boolean isJunior(JobPosting job) {
        return JUNIOR.matcher(job.title()).find();
    }

    /** En España, o remota con alcance europeo explícito. */
    public static boolean isSpainOrRemoteEurope(JobPosting job) {
        String location = job.location();
        if ("ES".equalsIgnoreCase(job.countryCode()) || SPAIN.matcher(location).find()) {
            return true;
        }
        boolean remote = job.remote() || REMOTE.matcher(location).find();
        return remote && EUROPE_SCOPE.matcher(location).find();
    }

    public static boolean mentions(Pattern technology, JobPosting job) {
        return technology.matcher(job.title()).find() || technology.matcher(job.description()).find();
    }
}
