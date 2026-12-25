FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS base
WORKDIR /app
EXPOSE 8080
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY ["Ai Whiteboard/", "./"]
RUN dotnet publish -c Release -o /out -p:UseAppHost=false
FROM base
COPY --from=build /out .
USER $APP_UID
ENTRYPOINT ["dotnet","Ai Whiteboard.dll"]
