package dev.ignacio.weatherglobe.layers;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class ThirdPartyDataTest {

    @Test
    void stripsControlCharactersAndCollapsesWhitespace() {
        assertEquals("Acme Corp", ThirdPartyData.cleanText("  Acme\n\t\u0000Corp  "));
    }

    @Test
    void truncatesByCodePointsWithoutSplittingEmoji() {
        String longName = "🚀".repeat(ThirdPartyData.MAX_TEXT_LENGTH + 5);

        String cleaned = ThirdPartyData.cleanText(longName);

        assertEquals(ThirdPartyData.MAX_TEXT_LENGTH, cleaned.codePointCount(0, cleaned.length()));
        assertTrue(Character.isSurrogatePair(cleaned.charAt(cleaned.length() - 2), cleaned.charAt(cleaned.length() - 1)));
    }

    @Test
    void nullBecomesEmptyText() {
        assertEquals("", ThirdPartyData.cleanText(null));
    }

    @Test
    void rejectsOutOfRangeAndNaNCoordinates() {
        assertFalse(ThirdPartyData.isValidCoordinate(91, 0));
        assertFalse(ThirdPartyData.isValidCoordinate(0, 180.5));
        assertFalse(ThirdPartyData.isValidCoordinate(Double.NaN, 0));
        assertTrue(ThirdPartyData.isValidCoordinate(-90, 180));
    }
}
