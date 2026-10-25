package dev.ignacio.weatherglobe.layers;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.EnumMap;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

/**
 * Guarda cada capa como JSON en disco para arrancar con datos aunque no haya red.
 * El nombre del fichero sale del enum, nunca de la petición: no hay path traversal posible.
 */
@Component
public class LayerSnapshotFiles {

    private static final Logger log = LoggerFactory.getLogger(LayerSnapshotFiles.class);

    private final Path dir;
    private final JsonMapper mapper;

    public LayerSnapshotFiles(@Value("${layers.snapshot-dir}") Path dir, JsonMapper mapper) {
        this.dir = dir;
        this.mapper = mapper;
    }

    /**
     * Escritura atómica: primero a un temporal y luego un move. Si el proceso muere a mitad,
     * queda el fichero anterior entero, nunca uno a medias.
     */
    public void save(LayerId id, Layer layer) {
        Path tmp = null;
        try {
            Files.createDirectories(dir);
            tmp = Files.createTempFile(dir, id.slug(), ".tmp");
            Files.write(tmp, mapper.writeValueAsBytes(layer));
            Files.move(tmp, file(id), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        } finally {
            deleteQuietly(tmp);
        }
    }

    /** Carga las copias que existan. Un fichero corrupto se ignora: no debe impedir arrancar. */
    public Map<LayerId, Layer> loadAll() {
        Map<LayerId, Layer> loaded = new EnumMap<>(LayerId.class);
        for (LayerId id : LayerId.values()) {
            Path file = file(id);
            if (!Files.isRegularFile(file)) {
                continue;
            }
            try {
                Layer layer = mapper.readValue(Files.readAllBytes(file), id.kind().type());
                if (layer.info() != null && id.slug().equals(layer.info().id())) {
                    loaded.put(id, layer);
                }
            } catch (IOException | JacksonException e) {
                log.warn("Ignoring unreadable snapshot {}: {}", file, e.getMessage());
            }
        }
        return loaded;
    }

    private Path file(LayerId id) {
        return dir.resolve(id.slug() + ".json");
    }

    private static void deleteQuietly(Path tmp) {
        if (tmp == null) {
            return;
        }
        try {
            Files.deleteIfExists(tmp);
        } catch (IOException e) {
            log.warn("Could not delete temp file {}", tmp);
        }
    }
}
