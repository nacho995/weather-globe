# --- Compilación: JDK completo + Maven (vía wrapper). No llega a la imagen final. ---
FROM eclipse-temurin:21.0.12_8-jdk-noble AS build
WORKDIR /src
# Primero solo lo que define las dependencias: si no cambia el pom, Docker reutiliza esta capa
# y no vuelve a descargar medio Maven Central en cada build.
COPY .mvn/ .mvn/
COPY mvnw pom.xml ./
RUN ./mvnw -B -q dependency:go-offline
COPY src/ src/
# Los tests corren en el CI, no aquí: la imagen se construye a partir de código ya verificado.
RUN ./mvnw -B -q package -DskipTests \
 && java -Djarmode=tools -jar target/*.jar extract --layers --launcher --destination /extracted

# --- Ejecución: solo JRE, sobre Alpine (imagen pequeña, menos paquetes que parchear). ---
FROM eclipse-temurin:21.0.12_8-jre-alpine-3.24
RUN addgroup -S app && adduser -S -G app -u 10001 app \
 && mkdir -p /app/data/layers && chown -R app:app /app/data
WORKDIR /app
# Capas de Spring Boot de la que menos cambia a la que más: al actualizar el código solo se
# reenvía la capa "application" (KB), no las dependencias (MB).
COPY --from=build /extracted/dependencies/ ./
COPY --from=build /extracted/spring-boot-loader/ ./
COPY --from=build /extracted/snapshot-dependencies/ ./
COPY --from=build /extracted/application/ ./
USER app

# MaxRAMPercentage: el heap se dimensiona según el límite del contenedor, no según la RAM de la
# máquina (sin esto, la JVM se reservaba 16 GB en el Mac). ExitOnOutOfMemoryError: si se queda
# sin memoria muere y Docker la reinicia, en vez de quedarse viva pero inservible.
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError" \
    LAYERS_SNAPSHOT_DIR=/app/data/layers
# 8081 (actuator) no se publica: solo lo usa el healthcheck desde dentro del contenedor.
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=5s --start-period=40s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8081/actuator/health || exit 1
ENTRYPOINT ["java", "org.springframework.boot.loader.launch.JarLauncher"]
