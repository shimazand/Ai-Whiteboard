
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using System.Net.Http.Json;
using System.Text.Json;

var builder = WebApplication.CreateBuilder(args);

var jwtSecret =
    builder.Configuration["JWT_SECRET"]
    ?? throw new Exception("JWT_SECRET missing");

var internalSecret =
    builder.Configuration["INTERNAL_SECRET"]
    ?? throw new Exception("INTERNAL_SECRET missing");

var signingKey = new SymmetricSecurityKey(
    Encoding.UTF8.GetBytes(jwtSecret));

builder.Services.AddAuthentication(
    JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.MapInboundClaims = false;

        options.TokenValidationParameters = new()
        {
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = signingKey,

            ValidateIssuer = true,
            ValidIssuer = "mirro",

            ValidateAudience = true,
            ValidAudience = "mirro-client",

            ValidateLifetime = true,
            ClockSkew = TimeSpan.Zero
        };
    });

builder.Services.AddAuthorization();

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
        policy.WithOrigins("http://localhost:4200")
              .AllowAnyHeader()
              .AllowAnyMethod());
});

builder.Services.AddHttpClient("SyncServer", client =>
{
    client.BaseAddress = new Uri(
        builder.Configuration["SYNC_API_URL"]
        ?? "http://localhost:1235");

    client.DefaultRequestHeaders.Add(
        "X-Internal-Secret", internalSecret);
});

var app = builder.Build();

app.UseCors();
app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/health", () => Results.Ok(new
{
    status = "healthy"
}));

// Generate a signed board-specific token.
string CreateToken(string boardId, string role)
{
    var claims = new[]
    {
        new Claim("sub", Guid.NewGuid().ToString()),
        new Claim("board_id", boardId),
        new Claim("role", role)
    };

    var token = new JwtSecurityToken(
        issuer: "mirro",
        audience: "mirro-client",
        claims: claims,
        expires: DateTime.UtcNow.AddHours(24),
        signingCredentials: new SigningCredentials(
            signingKey,
            SecurityAlgorithms.HmacSha256));

    return new JwtSecurityTokenHandler()
        .WriteToken(token);
}

// Check board access and write permissions.
bool CanAccess(
    ClaimsPrincipal user,
    string boardId,
    bool write = false)
{
    if (user.FindFirst("board_id")?.Value != boardId)
        return false;

    var role = user.FindFirst("role")?.Value;

    return write
        ? role is "owner" or "editor"
        : role is "owner" or "editor"
            or "commenter" or "viewer";
}

// Forward the Node.js response.
async Task<IResult> Forward(HttpResponseMessage response)
{
    return Results.Content(
        await response.Content.ReadAsStringAsync(),
        "application/json",
        statusCode: (int)response.StatusCode);
}

// Mandatory evaluation endpoint.
if (builder.Configuration["ENABLE_EVAL"] == "true")
{
    app.MapPost("/api/eval/session", () =>
    {
        var boardId = Guid.NewGuid().ToString();

        return Results.Ok(new
        {
            board_id = boardId,
            owner_token = CreateToken(boardId, "owner"),
            editor_token = CreateToken(boardId, "editor"),
            commenter_token = CreateToken(boardId, "commenter"),
            viewer_token = CreateToken(boardId, "viewer")
        });
    });
}

// Retrieve objects.
app.MapGet("/api/boards/{boardId}/objects",
    async (
        string boardId,
        ClaimsPrincipal user,
        IHttpClientFactory factory) =>
    {
        if (!CanAccess(user, boardId))
            return Results.Forbid();

        var client = factory.CreateClient("SyncServer");

        var response = await client.GetAsync(
            $"/internal/boards/{Uri.EscapeDataString(boardId)}/objects");

        return await Forward(response);
    })
    .RequireAuthorization();

// Create an object.
app.MapPost("/api/boards/{boardId}/objects",
    async (
        string boardId,
        JsonElement body,
        ClaimsPrincipal user,
        IHttpClientFactory factory) =>
    {
        if (!CanAccess(user, boardId, true))
            return Results.Forbid();

        var client = factory.CreateClient("SyncServer");

        var response = await client.PostAsJsonAsync(
            $"/internal/boards/{Uri.EscapeDataString(boardId)}/objects",
            body);

        return await Forward(response);
    })
    .RequireAuthorization();

// Modify an object.
app.MapPatch("/api/boards/{boardId}/objects/{id}",
    async (
        string boardId,
        string id,
        JsonElement body,
        ClaimsPrincipal user,
        IHttpClientFactory factory) =>
    {
        if (!CanAccess(user, boardId, true))
            return Results.Forbid();

        var client = factory.CreateClient("SyncServer");

        var response = await client.PatchAsJsonAsync(
            $"/internal/boards/{Uri.EscapeDataString(boardId)}/objects/{Uri.EscapeDataString(id)}",
            body);

        return await Forward(response);
    })
    .RequireAuthorization();

app.MapPost("/api/boards/{boardId}/versions",
    async (
        string boardId,
        JsonElement body,
        ClaimsPrincipal user,
        IHttpClientFactory factory) =>
    {
        if (!CanAccess(user, boardId, true))
            return Results.Forbid();

        var client = factory.CreateClient("SyncServer");

        var response = await client.PostAsJsonAsync(
            $"/internal/boards/{boardId}/versions",
            body
        );

        return await Forward(response);

    }).RequireAuthorization();

app.MapGet("/api/boards/{boardId}/versions",
    async (
        string boardId,
        ClaimsPrincipal user,
        IHttpClientFactory factory) =>
    {
        if (!CanAccess(user, boardId, false))
            return Results.Forbid();

        var client = factory.CreateClient("SyncServer");

        var response = await client.GetAsync(
            $"/internal/boards/{boardId}/versions"
        );

        return await Forward(response);

    }).RequireAuthorization();

app.MapPost(
    "/api/boards/{boardId}/versions/{versionId}/restore",
    async (
        string boardId,
        long versionId,
        ClaimsPrincipal user,
        IHttpClientFactory factory) =>
    {
        if (!CanAccess(user, boardId, true))
            return Results.Forbid();

        var client = factory.CreateClient("SyncServer");

        var response = await client.PostAsync(
            $"/internal/boards/{boardId}/versions/{versionId}/restore",
            null
        );

        return await Forward(response);

    }).RequireAuthorization();

app.Run();
