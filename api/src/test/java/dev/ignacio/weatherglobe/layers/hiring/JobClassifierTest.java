package dev.ignacio.weatherglobe.layers.hiring;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class JobClassifierTest {

    private static JobPosting titled(String title) {
        return new JobPosting(title, "", false, "", "");
    }

    @ParameterizedTest
    @CsvSource({
            "Senior Software Engineer, true",
            "Backend Developer (Java), true",
            "Machine Learning Engineer, true",
            "Desarrollador Full Stack, true",
            "Site Reliability Engineer (SRE), true",
            "Solutions Engineer, false",
            "Sales Engineer - EMEA, false",
            "Customer Support Engineer, false",
            "Account Executive, false",
            "Product Designer, false",
    })
    void recognisesEngineeringRoles(String title, boolean expected) {
        assertEquals(expected, JobClassifier.isEngineering(titled(title)));
    }

    @ParameterizedTest
    @CsvSource({
            "Junior Backend Engineer, true",
            "Graduate Software Engineer 2027, true",
            "Software Engineering Intern, true",
            "Associate Software Engineer, true",
            "Becario Desarrollo, true",
            "Senior Software Engineer, false",
            "Associate Director of Engineering, false",
            "Staff Engineer, false",
    })
    void recognisesEntryLevelRoles(String title, boolean expected) {
        assertEquals(expected, JobClassifier.isJunior(titled(title)));
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "Barcelona, Spain | false | '' | true",
            "Madrid | false | '' | true",
            "Remote - EMEA | false | '' | true",
            "Remote, Europe | false | '' | true",
            "Lisbon | true | ES | true",
            "Berlin; Remote (Europe) | false | '' | true",
            "Remote | false | '' | false",
            "Remote - US | false | '' | false",
            "London | false | '' | false",
            "Anywhere | true | '' | true",
            "Home based - EMEA | false | '' | true",
            "Home Based - Americas | false | '' | false",
            "Spain (Remote) | false | '' | true",
            // Remoto solo para residentes en otro país europeo: no sirve desde España.
            "Remote, Germany | false | '' | false",
    })
    void recognisesSpainOrEuropeanRemote(String location, boolean remote, String country, boolean expected) {
        assertEquals(expected, JobClassifier.isSpainOrRemoteEurope(new JobPosting("Engineer", location, remote, country, "")));
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "We use Python and Go | PYTHON | true",
            "Our stack: TypeScript, React, Node.js | TYPESCRIPT | true",
            "Experience with Java or Kotlin | JAVA | true",
            "Experience with JavaScript | JAVA | false",
            "C# and .NET Core | DOTNET | true",
            "ASP.NET services | DOTNET | true",
            "Docs at docs.stripe.net | DOTNET | false",
    })
    void detectsTheStackInTheDescription(String description, String technology, boolean expected) {
        var pattern = switch (technology) {
            case "PYTHON" -> JobClassifier.PYTHON;
            case "TYPESCRIPT" -> JobClassifier.TYPESCRIPT;
            case "JAVA" -> JobClassifier.JAVA;
            default -> JobClassifier.DOTNET;
        };
        assertEquals(expected, JobClassifier.mentions(pattern, new JobPosting("Engineer", "", false, "", description)));
    }
}
