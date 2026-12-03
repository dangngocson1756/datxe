FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src
COPY backend/ ./
RUN mvn -B -DskipTests package

FROM eclipse-temurin:21-jre-jammy
RUN apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/* && groupadd --gid 10001 app && useradd --uid 10001 --gid app --no-create-home app
WORKDIR /app
ARG SERVICE
COPY --from=build --chown=app:app /src/${SERVICE}/target/${SERVICE}-1.0.0.jar /app/app.jar
USER app
ENV JAVA_TOOL_OPTIONS="-Xms32m -Xmx192m -XX:ActiveProcessorCount=2"
ENTRYPOINT ["java","-jar","/app/app.jar"]
