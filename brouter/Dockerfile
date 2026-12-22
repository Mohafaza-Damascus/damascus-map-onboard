FROM eclipse-temurin:21-jre
WORKDIR /brouter
COPY brouter-1.7.10-all.jar ./brouter.jar
COPY profiles2/ ./profiles2/
# دمشق كلها داخل هالمربع (35-40 شرق، 30-35 شمال)
COPY segments4/E35_N30.rd5 ./segments4/
RUN mkdir -p customprofiles
EXPOSE 17777
CMD ["java", "-Xmx256M", "-Xms128M", "-DmaxRunningTime=300", "-cp", "brouter.jar", "btools.server.RouteServer", "segments4", "profiles2", "customprofiles", "17777", "4"]
