FROM mcr.microsoft.com/dotnet/sdk:10.0-noble AS provisioned

ENV DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1
WORKDIR /opt/trypane
COPY Snippet.csproj packages.lock.json NuGet.Config ./
COPY csvhelper.33.1.0.nupkg /opt/trypane/feed/
RUN dotnet restore --source /opt/trypane/feed --packages /opt/trypane/packages \
    --configfile NuGet.Config --locked-mode --disable-build-servers

FROM mcr.microsoft.com/dotnet/sdk:10.0-noble

ENV DOTNET_CLI_HOME=/work HOME=/work DOTNET_CLI_TELEMETRY_OPTOUT=1 \
    DOTNET_NOLOGO=1 DOTNET_EnableDiagnostics=0 NUGET_PACKAGES=/opt/trypane/packages
COPY --from=provisioned /opt/trypane/packages /opt/trypane/packages
COPY Snippet.csproj packages.lock.json NuGet.Config execute.sh LICENSE NOTICE.md /opt/trypane/
WORKDIR /work
USER 65532:65532
ENTRYPOINT ["/bin/sh", "/opt/trypane/execute.sh"]
